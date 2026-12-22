const test = require("node:test");
const assert = require("node:assert/strict");

const stub = (path, exports) => {
  const filename = require.resolve(path);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
};

const usersConnector = {
  getUserByPhone: async () => null,
  getUserByChatId: async () => null,
  addUser: async () => {},
  deleteUser: async () => {},
};

stub("../server", { usersConnector });
stub("../utils/remnawave", {
  getSubscriptionUrlByPhone: async () => "https://example.test/subscription",
});
stub("../utils/common", {
  getUserPersonalDataFromContext: (ctx) => ({ id: ctx.chatId }),
  generatePassword: () => "test-password",
  isMenuCommand: () => false,
});
stub("../components/buttons", {
  exitButtonScene: {},
  hideButtons: { reply_markup: { remove_keyboard: true } },
  withHomeButton: () => ({
    reply_markup: {
      inline_keyboard: [[{ callback_data: "go_back" }, { callback_data: "go_home" }]],
    },
  }),
});

const { registrationScene } = require("../commands/registration/registrationScene");

const createContext = () => {
  const messages = new Map();
  const markup = new Map();
  let nextId = 1;
  const state = {
    user: { chatId: 101, phone: "79998887766", name: "Test" },
    _botMessageIds: [],
    _userMessageIds: [],
  };
  const ctx = {
    chatId: 101,
    message: { text: "test@example.test" },
    session: {},
    wizard: { state },
    scene: { current: true, leave: async () => {} },
    sendChatAction: async () => {},
    reply: async (text) => {
      const message = { message_id: nextId++, text };
      messages.set(message.message_id, text);
      state._botMessageIds.push(message.message_id);
      return message;
    },
    telegram: {
      sendMessage: async (_, text) => {
        const message = { message_id: nextId++, text };
        messages.set(message.message_id, text);
        return message;
      },
      deleteMessage: async (_, id) => messages.delete(id),
      editMessageReplyMarkup: async (_, id, __, keyboard) => markup.set(id, keyboard),
    },
  };
  return { ctx, messages, markup };
};

test("успешная регистрация оставляет одно сообщение с результатом и ссылкой", async () => {
  const { ctx, messages, markup } = createContext();
  await registrationScene.steps[2](ctx);

  assert.equal(messages.size, 1);
  const [[messageId, text]] = messages;
  assert.match(text, /успешно зарегистрированы/i);
  assert.match(text, /https:\/\/example\.test\/subscription/);
  assert.deepEqual(markup.get(messageId).inline_keyboard[0].map((button) => button.callback_data), [
    "go_back",
    "go_home",
  ]);
});

test("ошибка проверки регистрации оставляет одно сообщение об ошибке", async () => {
  const { ctx, messages } = createContext();
  const original = usersConnector.getUserByPhone;
  usersConnector.getUserByPhone = async () => { throw new Error("test"); };
  try {
    await registrationScene.steps[2](ctx);
    assert.equal(messages.size, 1);
    assert.match([...messages.values()][0], /не удалось проверить данные/i);
  } finally {
    usersConnector.getUserByPhone = original;
  }
});
