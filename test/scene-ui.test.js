const test = require("node:test");
const assert = require("node:assert/strict");

const buttonsPath = require.resolve("../components/buttons");
const commonPath = require.resolve("../utils/common");
require.cache[buttonsPath] = {
  id: buttonsPath,
  filename: buttonsPath,
  loaded: true,
  exports: {
    getMainMenu: async () => ({ reply_markup: { inline_keyboard: [] } }),
    getMainMenuText: async () => "Главная",
    hideButtons: { reply_markup: { remove_keyboard: true } },
    withHomeButton: (extra = {}) => ({
      ...extra,
      reply_markup: { inline_keyboard: [[{ callback_data: "go_back" }, { callback_data: "go_home" }]] },
    }),
  },
};
require.cache[commonPath] = {
  id: commonPath,
  filename: commonPath,
  loaded: true,
  exports: {
    getUserPersonalDataFromContext: (ctx) => ({ id: ctx.chatId }),
    isMenuCommand: () => false,
  },
};

const { showMainMenu, showPage, showPreviousPage, exitToMenu } = require("../utils/scene-ui");

const createContext = (chatId) => {
  const calls = [];
  let nextId = 100;
  return {
    chatId,
    calls,
    telegram: {
      sendMessage: async (id, text) => {
        calls.push(["send", id, text]);
        return { message_id: nextId++ };
      },
      editMessageText: async (id, messageId, _, text) => {
        calls.push(["edit", id, messageId, text]);
      },
      editMessageReplyMarkup: async (id, messageId, _, markup) => {
        calls.push(["markup", id, messageId, markup]);
      },
      deleteMessage: async (id, messageId) => {
        calls.push(["delete", id, messageId]);
      },
    },
  };
};

test("информационная страница и возврат обновляют один экран", async () => {
  const ctx = createContext(1001);
  await showMainMenu(ctx);
  await showPage(ctx, "Информация");
  await showPreviousPage(ctx);
  assert.deepEqual(ctx.calls.filter(([name]) => name === "edit").map((call) => call[3]), [
    "Информация",
    "Главная",
  ]);
  assert.equal(ctx.calls.filter(([name]) => name === "send").length, 1);
});

test("результат сценария получает навигацию без нового меню", async () => {
  const ctx = createContext(1002);
  ctx.wizard = { state: { _botMessageIds: [9, 10], _userMessageIds: [] } };
  ctx.scene = { current: true, leave: async () => {} };
  await exitToMenu(ctx, { keepLastBotMessages: 1 });
  assert.ok(ctx.calls.some(([name, , messageId]) => name === "markup" && messageId === 10));
  assert.ok(!ctx.calls.some(([name, , text]) => name === "send" && text === "Главная"));
  assert.ok(!ctx.calls.some(([name, , messageId]) => name === "delete" && messageId === 10));
});
