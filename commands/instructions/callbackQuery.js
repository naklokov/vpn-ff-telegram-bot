const path = require("path");
const { CALLBACK_QUERY_DATA } = require("../../constants");
const { getMarkdownContentSync } = require("../../utils/common");
const { getUserPersonalDataFromContext } = require("../../utils/common");
const { showPage } = require("../../utils/scene-ui");
const { markScreenStale } = require("../../utils/screen-state");

const ipsec = require("./ipsec");
const vless = require("./vless");

const showInstructionPage = async (ctx, content, extra = {}) => {
  await showPage(ctx, content, extra);
};

const sendInstructionFile = async (ctx, filename) => {
  const { id: chatId } = getUserPersonalDataFromContext(ctx);
  markScreenStale(chatId);

  await ctx.telegram
    .sendDocument(chatId, {
      source: path.dirname(__filename) + "/reply/" + filename,
      filename,
    })
    .catch(function (error) {
      console.log(error);
    });
};

const instructionsIpsecCallbackQuery = async (ctx, queryData) => {
  if (queryData === CALLBACK_QUERY_DATA.instructionsAndroidIpsec) {
    const startReplyContent = getMarkdownContentSync(
      path.dirname(__filename) + "/reply/instructions-android-ipsec.md",
    );

    await sendInstructionFile(ctx, "vpn-android-npv.sswan");
    await showInstructionPage(ctx, startReplyContent);
  }

  if (queryData === CALLBACK_QUERY_DATA.instructionsIosIpsec) {
    await sendInstructionFile(ctx, "vpn-ios-npv.mobileconfig");

    const startReplyContent = getMarkdownContentSync(
      path.dirname(__filename) + "/reply/instructions-ios-ipsec.md",
    );

    await showInstructionPage(ctx, startReplyContent);
  }
};

const instructionsVlessCallbackQuery = async (ctx, queryData) => {
  if (queryData === CALLBACK_QUERY_DATA.instructionsAndroidVless) {
    const startReplyContent = getMarkdownContentSync(
      path.dirname(__filename) + "/reply/instructions-android.md",
    );

    await showInstructionPage(ctx, startReplyContent);
  }

  if (queryData === CALLBACK_QUERY_DATA.instructionsIosVless) {
    const startReplyContent = getMarkdownContentSync(
      path.dirname(__filename) + "/reply/instructions-ios.md",
    );
    await showInstructionPage(ctx, startReplyContent);
  }

  if (queryData === CALLBACK_QUERY_DATA.instructionsWindowsVless) {
    const startReplyContent = getMarkdownContentSync(
      path.dirname(__filename) + "/reply/instructions-windows.md",
    );
    await showInstructionPage(ctx, startReplyContent);
  }

  if (queryData === CALLBACK_QUERY_DATA.instructionsKeeneticVless) {
    const startReplyContent = getMarkdownContentSync(
      path.dirname(__filename) + "/reply/instructions-keenetic.md",
    );
    await showInstructionPage(ctx, startReplyContent, { parse_mode: "Markdown" });
  }
};

const instructionsCallbackQuery = async (ctx, queryData) => {
  if (queryData === CALLBACK_QUERY_DATA.instructionsIpsec) {
    await ipsec(ctx);
  }

  if (queryData === CALLBACK_QUERY_DATA.instructionsVless) {
    await vless(ctx);
  }
};

const getAllQueries = async (ctx, queryData) => {
  await instructionsCallbackQuery(ctx, queryData);
  await instructionsIpsecCallbackQuery(ctx, queryData);
  await instructionsVlessCallbackQuery(ctx, queryData);
};

module.exports = {
  instructionsCallbackQuery: getAllQueries,
};
