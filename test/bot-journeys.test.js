// Real Telegraf routing, sessions and scenes; Telegram and all integrations are fakes.
const test = require("node:test");
const assert = require("node:assert/strict");
process.env.BOT_TOKEN = "test-token";
process.env.VPN_SERVER_URL = "http://127.0.0.1:1";
process.env.API_TOKEN = "test";

const stub = (path, exports) => {
  const filename = require.resolve(path);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
};
let user = null;
const payments = [];
stub("../server", {
  usersConnector: {
    getUserByChatId: async () => user,
    getUserByPhone: async () => user,
    addUser: async (data) => { user = { ...data, isActive: true }; },
    deleteUser: async () => {},
  },
  paymentConnector: {
    savePayment: async (data) => { payments.push(data); return {}; },
  },
});
stub("../server/users", {});
stub("../utils/remnawave", {
  getSubscriptionUrlByPhone: async () => "https://example.test/subscription",
});
stub("../utils/recognize", { checkPayment: async () => true });
stub("../commands/pay/utils", { sendAdminPaymentInfo: async () => {} });
stub("../utils/shedulers/backup", { runBackupSheduller: () => {} });
stub("../utils/shedulers/paymentNotification", { runPaymentNotificationSheduler: () => {} });
stub("../utils/shedulers/dailyPaymentsReport", { runDailyPaymentsReportSheduler: () => {} });
stub("../utils/shedulers/toogleUserStatus", { runToogleUserStatusSheduler: () => {} });

const { Telegram } = require("telegraf");
const messages = new Map();
let nextMessage = 100;
Telegram.prototype.callApi = async (method, payload) => {
  if (method === "sendMessage") {
    const message = {
      message_id: nextMessage++,
      chat: { id: payload.chat_id, type: "private" },
      text: payload.text,
      reply_markup: payload.reply_markup,
    };
    messages.set(message.message_id, message);
    return message;
  }
  if (method === "editMessageText") {
    const message = messages.get(payload.message_id);
    if (!message) throw new Error("message not found");
    Object.assign(message, { text: payload.text, reply_markup: payload.reply_markup });
    return message;
  }
  if (method === "editMessageReplyMarkup") {
    const message = messages.get(payload.message_id);
    if (!message) throw new Error("message not found");
    message.reply_markup = payload.reply_markup;
    return message;
  }
  if (method === "deleteMessage") {
    messages.delete(payload.message_id);
    return true;
  }
  if (method === "answerCallbackQuery" || method === "sendChatAction") return true;
  throw new Error(`Unexpected Telegram API method: ${method}`);
};

const bot = require("../vpn-bot")();
bot.botInfo = { id: 1, is_bot: true, username: "test_bot", first_name: "Test" };
let updateId = 1;
const chat = { id: 999001, type: "private", username: "test_user" };
const from = { id: chat.id, is_bot: false, first_name: "Test", username: "test_user" };

const send = async (text, extra = {}) => bot.handleUpdate({
  update_id: updateId++,
  message: { message_id: nextMessage++, date: 1, chat, from, text, ...extra },
});
const callback = async (data) => {
  const message = [...messages.values()].reverse().find((item) =>
    item.reply_markup?.inline_keyboard?.flat().some((button) => button.callback_data === data),
  );
  assert.ok(message, `Кнопка ${data} не найдена`);
  await bot.handleUpdate({
    update_id: updateId++,
    callback_query: { id: `cb-${updateId}`, from, chat_instance: "test", data, message },
  });
};
const visible = () => [...messages.values()].map((item) => item.text);

test("пользователь регистрируется, открывает поддержку и оплачивает подписку", async () => {
  await send("/start", { entities: [{ type: "bot_command", offset: 0, length: 6 }] });
  await callback("registration");
  await send("79998887766");
  await send("user@example.test");
  assert.equal(user?.phone, "79998887766");
  assert.ok(visible().some((text) => /успешно зарегистрированы/i.test(text)));
  assert.ok(visible().some((text) => text.includes("https://example.test/subscription")));

  await callback("go_home");
  await callback("help");
  assert.ok(visible().some((text) => /проблем/i.test(text)));
  await callback("go_home");
  await callback("pay");
  await callback("1_300");
  await send("", { document: { file_id: "fake-file", mime_type: "application/pdf" } });
  assert.equal(payments.length, 1);
  assert.equal(payments[0].period, 1);
  assert.equal(payments[0].amount, 300);
  assert.ok(visible().some((text) => /успешно продлён/i.test(text)));
});
