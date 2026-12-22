const { USERS_TEXT } = require("../constants");
const {
  getMainMenu,
  getMainMenuText,
  hideButtons,
  exitButtonScene,
  HOME_CALLBACK,
  withHomeButton,
} = require("../components/buttons");
const { getUserPersonalDataFromContext, isMenuCommand } = require("./common");
const {
  getScreen,
  setScreen,
  clearScreen,
  markScreenStale,
  rememberPage,
  popPage,
  clearHistory,
} = require("./screen-state");

const REPLY_METHODS = [
  "reply",
  "replyWithHTML",
  "replyWithMarkdown",
  "replyWithMarkdownV2",
];

const initSceneTracking = (ctx) => {
  if (!ctx.wizard?.state) {
    return;
  }

  if (!Array.isArray(ctx.wizard.state._botMessageIds)) {
    ctx.wizard.state._botMessageIds = [];
  }

  if (!Array.isArray(ctx.wizard.state._userMessageIds)) {
    ctx.wizard.state._userMessageIds = [];
  }
};

const trackBotMessage = (ctx, message) => {
  if (!message?.message_id || !ctx.wizard?.state?._botMessageIds) {
    return;
  }

  ctx.wizard.state._botMessageIds.push(message.message_id);
};

const trackUserMessage = (ctx) => {
  if (!ctx.message?.message_id || !ctx.wizard?.state?._userMessageIds) {
    return;
  }

  ctx.wizard.state._userMessageIds.push(ctx.message.message_id);
};

const patchReplyMethods = (ctx) => {
  if (ctx._sceneUiReplyPatched) {
    return;
  }

  ctx._sceneUiReplyPatched = true;

  for (const methodName of REPLY_METHODS) {
    const originalMethod = ctx[methodName]?.bind(ctx);
    if (!originalMethod) {
      continue;
    }

    ctx[methodName] = async (...args) => {
      const message = await originalMethod(...args);
      trackBotMessage(ctx, message);
      return message;
    };
  }
};

const removeReplyKeyboard = async (ctx) => {
  const { id: chatId } = getUserPersonalDataFromContext(ctx);
  if (!chatId) {
    return;
  }

  try {
    const message = await ctx.telegram.sendMessage(chatId, "\u200b", hideButtons);
    await ctx.telegram.deleteMessage(chatId, message.message_id);
  } catch {
    // ignore: keyboard may already be hidden
  }
};

const deleteTrackedSceneMessages = async (ctx, options = {}) => {
  const { keepLastBotMessages = 0 } = options;
  const botMessageIds = [
    ...(options.botMessageIds ?? ctx.wizard?.state?._botMessageIds ?? []),
  ];
  const userMessageIds =
    options.userMessageIds ?? ctx.wizard?.state?._userMessageIds ?? [];
  const { id: chatId } = getUserPersonalDataFromContext(ctx);

  if (!chatId) {
    return;
  }

  const botIdsToDelete =
    keepLastBotMessages > 0
      ? botMessageIds.slice(0, -keepLastBotMessages)
      : botMessageIds;

  for (const messageId of [...botIdsToDelete, ...userMessageIds]) {
    try {
      await ctx.telegram.deleteMessage(chatId, messageId);
    } catch {
      // message may be too old or already deleted
    }
  }
};

const isMessageNotModified = (error) => {
  const description = error?.response?.description || error?.description || "";
  return String(description).toLowerCase().includes("message is not modified");
};

const retireScreen = async (telegram, chatId, messageId) => {
  try {
    await telegram.deleteMessage(chatId, messageId);
  } catch {
    try {
      await telegram.editMessageReplyMarkup(chatId, messageId, undefined, {
        inline_keyboard: [],
      });
    } catch {
      // screen message is already gone
    }
  }
};

const getMainMenuExtra = async (ctx) => {
  const menu = await getMainMenu(ctx);

  return {
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...menu,
  };
};

const showScreen = async (ctx, text, extra = {}, options = {}) => {
  const { forceNew = false, remember = true } = options;
  const { id: chatId } = getUserPersonalDataFromContext(ctx);
  if (!chatId) {
    return;
  }

  const screen = getScreen(chatId);
  if (remember && screen?.page) {
    rememberPage(chatId, screen.page);
  }
  const clickedId = ctx.callbackQuery?.message?.message_id;
  const canEdit =
    !forceNew &&
    screen?.pinnedToTail &&
    screen.messageId &&
    (clickedId == null || Number(clickedId) === Number(screen.messageId));

  if (canEdit) {
    try {
      await ctx.telegram.editMessageText(
        chatId,
        screen.messageId,
        undefined,
        text,
        extra,
      );
      setScreen(chatId, screen.messageId, { text, extra });
      return screen.messageId;
    } catch (error) {
      if (isMessageNotModified(error)) {
        setScreen(chatId, screen.messageId, { text, extra });
        return screen.messageId;
      }
    }
  }

  if (screen?.messageId) {
    await retireScreen(ctx.telegram, chatId, screen.messageId);
  }

  const message = await ctx.telegram.sendMessage(chatId, text, extra);
  setScreen(chatId, message.message_id, { text, extra });
  return message.message_id;
};

const showPage = async (ctx, text, extra = {}, options = {}) =>
  showScreen(ctx, text, withHomeButton(extra), options);

const showMainMenu = async (ctx, options = {}) => {
  const { id: chatId } = getUserPersonalDataFromContext(ctx);
  clearHistory(chatId);
  const text = await getMainMenuText(ctx);
  const extra = await getMainMenuExtra(ctx);
  return showScreen(ctx, text, extra, { ...options, remember: false });
};

const showPreviousPage = async (ctx) => {
  const { id: chatId } = getUserPersonalDataFromContext(ctx);
  const page = popPage(chatId);
  if (!page) {
    return showMainMenu(ctx);
  }
  return showScreen(ctx, page.text, page.extra, { remember: false });
};

const dismissCurrentScreen = async (ctx) => {
  const { id: chatId } = getUserPersonalDataFromContext(ctx);
  if (!chatId) {
    return;
  }

  const screen = getScreen(chatId);
  clearScreen(chatId);

  if (screen?.messageId) {
    await retireScreen(ctx.telegram, chatId, screen.messageId);
  }
};

const exitToMenu = async (ctx, options = {}) => {
  const {
    showMenu = true,
    cleanScene = true,
    keepLastBotMessages = 0,
    forceNewMenu = true,
  } = options;

  const botMessageIds = [...(ctx.wizard?.state?._botMessageIds ?? [])];
  const userMessageIds = [...(ctx.wizard?.state?._userMessageIds ?? [])];

  if (ctx.scene?.current) {
    await ctx.scene.leave();
  }

  if (cleanScene) {
    await deleteTrackedSceneMessages(ctx, {
      keepLastBotMessages,
      botMessageIds,
      userMessageIds,
    });
  }

  await removeReplyKeyboard(ctx);

  if (keepLastBotMessages > 0) {
    const { id: chatId } = getUserPersonalDataFromContext(ctx);
    const messageId = botMessageIds[botMessageIds.length - 1];
    if (messageId) {
      try {
        await ctx.telegram.editMessageReplyMarkup(
          chatId,
          messageId,
          undefined,
          withHomeButton().reply_markup,
        );
        setScreen(chatId, messageId);
        return;
      } catch {
        // Keep the result in the chat if Telegram cannot attach navigation.
        markScreenStale(chatId);
        await showPage(ctx, "Выберите действие ниже.", {}, { forceNew: true });
        return;
      }
    }
  }

  if (showMenu) {
    await showMainMenu(ctx, {
      forceNew: forceNewMenu || keepLastBotMessages > 0,
    });
  }
};

const consumeSceneEntryCallback = async (ctx) => {
  if (
    !ctx.wizard ||
    ctx.wizard.cursor <= 0 ||
    !ctx.callbackQuery?.data ||
    !isMenuCommand(ctx.callbackQuery.data) ||
    ctx.wizard.state?._entryCallbackConsumed
  ) {
    return false;
  }

  ctx.wizard.state._entryCallbackConsumed = true;

  try {
    await ctx.answerCbQuery();
  } catch {
    // ignore
  }

  return true;
};

const showSceneExitKeyboard = async (ctx, text) => {
  await ctx.reply(text, exitButtonScene);
};

const applySceneUi = (scene) => {
  scene.enter(async (ctx, next) => {
    const { id: chatId } = getUserPersonalDataFromContext(ctx);
    const page = getScreen(chatId)?.page;
    if (page) {
      rememberPage(chatId, page);
    }
    await dismissCurrentScreen(ctx);
    return next();
  });

  scene.action(HOME_CALLBACK, async (ctx) => {
    await exitToMenu(ctx);
  });

  scene.hears(
    [USERS_TEXT.exitScene, USERS_TEXT.goToMain, USERS_TEXT.mainMenu],
    async (ctx) => {
      try {
        await ctx.deleteMessage();
      } catch {
        // message may already be gone
      }
      await exitToMenu(ctx);
    },
  );

  scene.use(async (ctx, next) => {
    initSceneTracking(ctx);
    patchReplyMethods(ctx);
    trackUserMessage(ctx);

    if (await consumeSceneEntryCallback(ctx)) {
      return;
    }

    await next();
  });
};

module.exports = {
  applySceneUi,
  exitToMenu,
  showMainMenu,
  showPage,
  showScreen,
  showSceneExitKeyboard,
  dismissCurrentScreen,
  showPreviousPage,
};
