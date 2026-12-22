const test = require("node:test");
const assert = require("node:assert/strict");

const stub = (path, exports) => {
  const filename = require.resolve(path);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
};

let dbUser;
let payments;
let paymentsError;
const phone = "79998887766";
stub("../server", {
  usersConnector: {
    getUserByPhone: async () => dbUser,
    getUserByChatId: async () => dbUser,
  },
  paymentConnector: {
    getPayments: async () => {
      if (paymentsError) throw new Error("unavailable");
      return payments;
    },
  },
});
stub("../utils/remnawave", {
  getSubscriptionUrlByPhone: async () => "https://example.test/subscription",
});
stub("../utils/common", {
  getUserPersonalDataFromContext: (ctx) => ({ id: ctx.chatId }),
  isMenuCommand: () => false,
});
stub("../utils/registration-link", {
  buildRegistrationUrl: () => "https://example.test/register",
});

const { checkUserScene } = require("../commands/checkUser/checkUserScene");
const { getMainMenu } = require("../components/buttons");
const { ADMIN_CHAT_ID, CMD } = require("../constants");

const makeContext = () => {
  let nextId = 10;
  const messages = new Map([[1, "Введите логин пользователя"]]);
  const markup = new Map();
  const options = new Map();
  const state = { _botMessageIds: [1], _userMessageIds: [] };
  const ctx = {
    chatId: ADMIN_CHAT_ID,
    message: { text: phone },
    wizard: { state },
    scene: { current: true, leave: async () => {} },
    reply: async (text, extra) => {
      const message = { message_id: nextId++, text };
      messages.set(message.message_id, text);
      options.set(message.message_id, extra);
      state._botMessageIds.push(message.message_id);
      return message;
    },
    telegram: {
      getChat: async () => ({ username: "test_user" }),
      sendMessage: async (_, text) => {
        const message = { message_id: nextId++, text };
        messages.set(message.message_id, text);
        return message;
      },
      deleteMessage: async (_, id) => messages.delete(id),
      editMessageReplyMarkup: async (_, id, __, keyboard) => markup.set(id, keyboard),
    },
  };
  return { ctx, messages, markup, options };
};

test("административное меню скрывает миграцию и рассылку по email", async () => {
  dbUser = { chatId: ADMIN_CHAT_ID, phone };
  const menu = await getMainMenu({ chatId: ADMIN_CHAT_ID });
  const callbacks = menu.reply_markup.inline_keyboard.flat().map((button) => button.callback_data);
  assert.ok(callbacks.includes(CMD.checkUser));
  assert.ok(callbacks.includes(CMD.rupor));
  assert.ok(!callbacks.includes(CMD.migrateToSlave));
  assert.ok(!callbacks.includes(CMD.emailRupor));
});

test("информация о пользователе остаётся одним сообщением с последним платежом", async () => {
  dbUser = { phone, chatId: 12345, isActive: true, expiredDate: "2030-10-12T12:00:00Z", serverPrefix: "REMNAWAVE" };
  paymentsError = false;
  payments = [
    { phone: "89998887766", date: "2029-03-01T12:00:00Z" },
    { phone, date: "2029-05-10T12:00:00Z" },
    { phone: "79990000000", date: "2031-01-01T12:00:00Z" },
    { phone, date: "invalid" },
  ];
  const { ctx, messages, markup, options } = makeContext();
  await checkUserScene.steps[1](ctx);
  assert.equal(messages.size, 1);
  const [[messageId, text]] = messages;
  assert.match(text, /Информация о пользователе <code>79998887766<\/code>/);
  assert.equal(options.get(messageId).parse_mode, "HTML");
  assert.match(text, /Активен/);
  assert.match(text, /Telegram: @test_user/);
  assert.doesNotMatch(text, /Сервер:/);
  assert.match(text, /Дата окончания подписки: 12\.10\.2030/);
  assert.match(text, /Дата последнего платежа: 10\.05\.2029/);
  assert.match(text, /https:\/\/example\.test\/subscription/);
  assert.deepEqual(markup.get(messageId).inline_keyboard.at(-1).map((button) => button.callback_data), [
    "go_back", "go_home",
  ]);
});

test("Telegram без username и недоступный профиль отображаются корректно", async () => {
  dbUser = { phone, chatId: 12345, isActive: true };
  paymentsError = false;
  payments = [];
  const noUsername = makeContext();
  noUsername.ctx.telegram.getChat = async (id) => {
    assert.equal(id, 12345);
    return {};
  };
  await checkUserScene.steps[1](noUsername.ctx);
  assert.match([...noUsername.messages.values()][0], /Telegram: не указан/);

  const unavailable = makeContext();
  unavailable.ctx.telegram.getChat = async () => { throw new Error("unavailable"); };
  await checkUserScene.steps[1](unavailable.ctx);
  assert.match([...unavailable.messages.values()][0], /Telegram: недоступен/);

  dbUser = { phone, isActive: true };
  const unlinked = makeContext();
  unlinked.ctx.telegram.getChat = async () => { throw new Error("must not be called"); };
  await checkUserScene.steps[1](unlinked.ctx);
  assert.match([...unlinked.messages.values()][0], /Telegram: Telegram не привязан/);
});

test("отсутствие платежей и ошибка получения платежей различаются", async () => {
  dbUser = { phone, isActive: false };
  paymentsError = false;
  payments = [];
  const first = makeContext();
  await checkUserScene.steps[1](first.ctx);
  assert.match([...first.messages.values()][0], /платежей не найдено/);

  paymentsError = true;
  const second = makeContext();
  await checkUserScene.steps[1](second.ctx);
  assert.match([...second.messages.values()][0], /Дата последнего платежа: недоступна/);
});

test("для неизвестного пользователя сохраняется одно сообщение", async () => {
  dbUser = null;
  const { ctx, messages } = makeContext();
  await checkUserScene.steps[1](ctx);
  assert.equal(messages.size, 1);
  assert.match([...messages.values()][0], /отсутствует в БД/);
});
