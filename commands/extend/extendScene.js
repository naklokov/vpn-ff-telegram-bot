const { Scenes } = require("telegraf");
const {
  SCENE_IDS,
  PHONE_REGEXP,
  ADMIN_CHAT_ID,
  USERS_TEXT,
} = require("../../constants");
const { exitButtonScene } = require("../../components/buttons");
const logger = require("../../utils/logger");
const { getUserPersonalDataFromContext } = require("../../utils/common");
const { normalizeRuPhoneToMsisdn } = require("../../utils/phone");
const { usersConnector } = require("../../server");
const { exitToMenu } = require("../../utils/scene-ui");

const extendScene = new Scenes.WizardScene(
  SCENE_IDS.EXTEND,
  async (ctx) => {
    const { id: chatId } = getUserPersonalDataFromContext(ctx);
    if (chatId !== ADMIN_CHAT_ID) {
      await ctx.reply("Вам сюда нельзя)");
      await exitToMenu(ctx, { keepLastBotMessages: 1 });
      return;
    }

    await ctx.reply("Введите логин пользователя", exitButtonScene);
    return ctx.wizard.next();
  },
  async (ctx) => {
    // инициализация формы пользователя
    ctx.wizard.state.extend = {};
    const userPhone = normalizeRuPhoneToMsisdn(ctx.message?.text);
    if (!userPhone || !PHONE_REGEXP.test(userPhone)) {
      await ctx.reply("Логин введён некорректно", exitButtonScene);
      return;
    }

    ctx.wizard.state.extend.login = userPhone;
    await ctx.reply("Введите количество месяцев для продления", exitButtonScene);
    return ctx.wizard.next();
  },
  async (ctx) => {
    try {
      const payedMonths = parseInt(ctx.message.text, 10);
      if (isNaN(payedMonths)) {
        await ctx.reply("Количество месяцев введено некорректно", exitButtonScene);
        return;
      }
      ctx.wizard.state.extend.months = payedMonths;
      const phone = ctx?.wizard?.state?.extend?.login;
      const months = payedMonths;

      if (!phone || !months) {
        throw Error("Некорректные данные для продления периода");
      }

      await usersConnector.extendUserByPhone(phone, months);
      await ctx.reply(`✅ Пользователь ${phone} успешно продлён на ${months} мес`);
      await exitToMenu(ctx, { keepLastBotMessages: 1 });
    } catch (error) {
      await ctx.reply("⚠️ Не удалось продлить подписку. Обратитесь в поддержку.\n\nКод: EXTEND_FAILED");
      logger.error("Произошла ошибка при продлении периода", error);
      await exitToMenu(ctx, { keepLastBotMessages: 1 });
    }
  },
);

extendScene.hears(USERS_TEXT.exitScene, async (ctx) => {
  await exitToMenu(ctx);
});

module.exports = { extendScene };
