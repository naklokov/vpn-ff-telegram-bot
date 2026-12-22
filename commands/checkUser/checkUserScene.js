const { Scenes } = require("telegraf");
const {
  SCENE_IDS,
  PHONE_REGEXP,
  ADMIN_CHAT_ID,
  USERS_TEXT,
} = require("../../constants");
const { exitButtonScene } = require("../../components/buttons");
const { usersConnector, paymentConnector } = require("../../server");
const { getUserPersonalDataFromContext } = require("../../utils/common");
const dayjs = require("dayjs");
const { getSubscriptionUrlByPhone } = require("../../utils/remnawave");
const { normalizeRuPhoneToMsisdn } = require("../../utils/phone");
const { exitToMenu } = require("../../utils/scene-ui");

const escapeHtml = (value) => String(value)
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;");

const checkUserScene = new Scenes.WizardScene(
  SCENE_IDS.CHECK_USER,
  async (ctx) => {
    const { id: chatId } = getUserPersonalDataFromContext(ctx);
    if (chatId !== ADMIN_CHAT_ID) {
      await ctx.reply("Вам сюда нельзя)");
      await exitToMenu(ctx, { keepLastBotMessages: 1 });
      return;
    }
    // инициализация формы пользователя
    ctx.wizard.state.extend = {};

    await ctx.reply("Введите логин пользователя", exitButtonScene);
    return ctx.wizard.next();
  },
  async (ctx) => {
    const normalizedPhone = normalizeRuPhoneToMsisdn(ctx.message?.text);
    if (!normalizedPhone || !PHONE_REGEXP.test(normalizedPhone)) {
      await ctx.reply("Логин введён некорректно", exitButtonScene);
      return;
    }

    try {
      const dbUser = await usersConnector.getUserByPhone(normalizedPhone);
      if (!dbUser) {
        await ctx.reply(
          `Пользователь с номером ${normalizedPhone} отсутствует в БД`,
        );
        await exitToMenu(ctx, { keepLastBotMessages: 1 });
        return;
      }

      const [paymentsResult, subscriptionResult, telegramResult] = await Promise.allSettled([
        paymentConnector.getPayments(),
        getSubscriptionUrlByPhone(normalizedPhone),
        dbUser.chatId
          ? Promise.resolve().then(() => ctx.telegram.getChat(dbUser.chatId))
          : Promise.resolve(null),
      ]);
      const statusText = dbUser.isActive ? "🟢 Активен" : "🔴 Не активен";
      const telegramUsername = !dbUser.chatId
        ? "Telegram не привязан"
        : telegramResult.status === "rejected"
          ? "недоступен"
          : telegramResult.value?.username
            ? `@${telegramResult.value.username}`
            : "не указан";
      const expiry = dayjs(dbUser.expiredDate);
      const expiredDateText = dbUser.expiredDate && expiry.isValid()
        ? expiry.format("DD.MM.YYYY")
        : "не указана";
      let lastPaymentText = "недоступна";
      if (paymentsResult.status === "fulfilled") {
        const timestamps = paymentsResult.value
          .filter((payment) => {
            try {
              return normalizeRuPhoneToMsisdn(payment.phone) === normalizedPhone;
            } catch {
              return false;
            }
          })
          .map((payment) => payment.date ? new Date(payment.date).getTime() : NaN)
          .filter(Number.isFinite);
        lastPaymentText = timestamps.length
          ? dayjs(timestamps.reduce((latest, value) => Math.max(latest, value))).format("DD.MM.YYYY")
          : "платежей не найдено";
      }
      const subscriptionUrl = subscriptionResult.status === "fulfilled"
        ? subscriptionResult.value
        : null;
      await ctx.reply(
        `Информация о пользователе <code>${normalizedPhone}</code>\n\n` +
          `Статус: ${statusText}\n` +
          `Telegram: ${escapeHtml(telegramUsername)}\n` +
          `Дата окончания подписки: ${expiredDateText}\n` +
          `Дата последнего платежа: ${lastPaymentText}` +
          (subscriptionUrl ? `\n\nСсылка на подписку:\n${escapeHtml(subscriptionUrl)}` : ""),
        { parse_mode: "HTML" },
      );
    } catch (error) {
      await ctx.reply("Не удалось получить информацию о пользователе.");
      console.error(error);
    }

    await exitToMenu(ctx, { keepLastBotMessages: 1 });
  },
);

checkUserScene.hears(USERS_TEXT.exitScene, async (ctx) => {
  await exitToMenu(ctx);
});

module.exports = { checkUserScene };
