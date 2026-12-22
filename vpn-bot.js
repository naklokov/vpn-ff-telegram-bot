const { Telegraf, Scenes, session } = require("telegraf");
const logger = require("./utils/logger");

const startCommand = require("./commands/start");
const registrationCommand = require("./commands/registration");
const bindEmailCommand = require("./commands/bindEmail");
const ruporCommand = require("./commands/rupor");
const emailRuporCommand = require("./commands/emailRupor");
const extendCommand = require("./commands/extend");
const payCommand = require("./commands/pay");
const migrateToSlaveCommand = require("./commands/migrateToSlave");
const checkUserCommand = require("./commands/checkUser");
const infoCommand = require("./commands/info");
const helpCommand = require("./commands/help");
const instructionsCommand = require("./commands/instructions");
const referralCommand = require("./commands/referral");
const statusCommand = require("./commands/status");
const { CMD, USERS_TEXT } = require("./constants");
const {
  registrationScene,
} = require("./commands/registration/registrationScene");
const { extendScene } = require("./commands/extend/extendScene");
const { ruporScene } = require("./commands/rupor/ruporScene");
const { emailRuporScene } = require("./commands/emailRupor/emailRuporScene");
const {
  migrateToSlaveScene,
} = require("./commands/migrateToSlave/migrateToSlaveScene");
const { checkUserScene } = require("./commands/checkUser/checkUserScene");
const { payScene } = require("./commands/pay/payScene");
const { bindEmailScene } = require("./commands/bindEmail/bindEmailScene");

const {
  instructionsCallbackQuery,
} = require("./commands/instructions/callbackQuery");
const { runBackupSheduller } = require("./utils/shedulers/backup");
const {
  runPaymentNotificationSheduler,
} = require("./utils/shedulers/paymentNotification");
const {
  runDailyPaymentsReportSheduler,
} = require("./utils/shedulers/dailyPaymentsReport");
const {
  runToogleUserStatusSheduler,
} = require("./utils/shedulers/toogleUserStatus");
const {
  extendOnErrorCallbackQuery,
} = require("./commands/extend/callbackQuery");
const { applySceneUi, exitToMenu, showMainMenu, showPage, showPreviousPage } = require("./utils/scene-ui");
const {
  ADMIN_MENU_SEPARATOR_CALLBACK,
  HOME_CALLBACK,
  BACK_CALLBACK,
} = require("./components/buttons");
const { markScreenStale, getScreen } = require("./utils/screen-state");
const { getUserPersonalDataFromContext } = require("./utils/common");
const { isBotBlockedError } = require("./utils/telegram-errors");
const { usersConnector } = require("./server");

const markUserAsBlocked = async (chatId) => {
  if (!chatId) {
    return;
  }

  try {
    await usersConnector.updateUserById(chatId, { isActive: false });
  } catch (updateError) {
    logger.error(updateError, chatId);
  }
};

const handleBlockedUser = async (chatId) => {
  logger.warn(`Пользователь ${chatId} заблокировал бота`);
  await markUserAsBlocked(chatId);
};

const isOutsideScene = (ctx) => !ctx.scene?.current;

const bot = new Telegraf(process.env.BOT_TOKEN, { handlerTimeout: 20000 });

const setupBot = () => {
  // ежедневное создание бекапов
  runBackupSheduller(bot);
  // ежедневное напоминание об оплате за 2 дня
  runPaymentNotificationSheduler(bot);
  // ежедневный отчёт по оплатам за прошедшие сутки (админу)
  runDailyPaymentsReportSheduler(bot);
  // выставление признака активный/неактивный пользователь
  runToogleUserStatusSheduler("0 * * * *");

  const scenes = [
    registrationScene,
    extendScene,
    ruporScene,
    emailRuporScene,
    migrateToSlaveScene,
    checkUserScene,
    payScene,
    bindEmailScene,
  ];
  scenes.forEach(applySceneUi);

  const stage = new Scenes.Stage(scenes);

  bot.use(session());
  bot.use(async (ctx, next) => {
    if (ctx.callbackQuery) {
      try {
        await ctx.answerCbQuery();
      } catch {
        // callback may already be answered
      }
    }

    if (ctx.message?.chat?.id) {
      markScreenStale(ctx.message.chat.id);
    }

    return next();
  });
  bot.use(stage.middleware());

  bot.start(startCommand);

  bot.action(CMD.info, infoCommand);
  bot.action(CMD.referral, referralCommand);
  bot.action(CMD.status, statusCommand);
  bot.action(CMD.extend, extendCommand);
  bot.action(CMD.migrateToSlave, migrateToSlaveCommand);
  bot.action(CMD.checkUser, checkUserCommand);
  bot.action(CMD.instructions, instructionsCommand);
  bot.action(CMD.registration, registrationCommand);
  bot.action(CMD.bindEmail, bindEmailCommand);
  bot.action(CMD.rupor, ruporCommand);
  bot.action(CMD.emailRupor, emailRuporCommand);
  bot.action(CMD.pay, payCommand);
  bot.action(CMD.help, helpCommand);

  bot.action(ADMIN_MENU_SEPARATOR_CALLBACK, async (ctx) => {
    await ctx.answerCbQuery();
  });

  bot.action(HOME_CALLBACK, async (ctx) => {
    if (ctx.scene?.current) {
      await exitToMenu(ctx);
      return;
    }

    await showMainMenu(ctx);
  });
  bot.action(BACK_CALLBACK, showPreviousPage);

  bot.hears(
    [USERS_TEXT.goToMain, USERS_TEXT.mainMenu, USERS_TEXT.exitScene],
    async (ctx) => {
      try {
        await ctx.deleteMessage();
      } catch {
        // message may already be gone
      }
      await exitToMenu(ctx, { forceNewMenu: false });
    },
  );

  bot.catch(async (err, ctx) => {
    const { id: chatId } = getUserPersonalDataFromContext(ctx);

    if (isBotBlockedError(err)) {
      await handleBlockedUser(chatId);
      return;
    }

    logger.error(err, chatId);

    try {
      if (ctx.scene?.current) {
        await exitToMenu(ctx, { showMenu: false });
      }
      await showPage(ctx, "⚠️ Произошла ошибка. Попробуйте ещё раз или обратитесь в поддержку.\n\nКод: BOT_ERROR");
    } catch (sendError) {
      if (isBotBlockedError(sendError)) {
        await handleBlockedUser(chatId);
        return;
      }

      logger.error(sendError, chatId);
    }
  });

  bot.on("callback_query", async (ctx) => {
    const queryData = ctx?.update?.callback_query?.data;

    await instructionsCallbackQuery(ctx, queryData);
    await extendOnErrorCallbackQuery(ctx, queryData);
  });

  bot.on("text", async (ctx) => {
    if (!isOutsideScene(ctx)) {
      return;
    }

    const text = ctx.message?.text ?? "";
    if (text.startsWith("/")) {
      return;
    }

    const isBotCommand = ctx.message?.entities?.some(
      (entity) => entity.type === "bot_command",
    );
    if (isBotCommand) {
      return;
    }

    const { id: chatId } = getUserPersonalDataFromContext(ctx);
    if (!getScreen(chatId)) {
      await showMainMenu(ctx);
    }
  });

  return bot;
};

// Enable graceful stop
process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));

module.exports = setupBot;
