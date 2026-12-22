const { Markup } = require("telegraf");
const {
  CALLBACK_QUERY_DATA,
  IOS_INSTRUCTIONS_LINK,
  ANDROID_INSTRUCTIONS_LINK,
} = require("../../../constants");
const { usersConnector } = require("../../../server");
const { getUserPersonalDataFromContext } = require("../../../utils/common");
const { getVlessConnectionString } = require("../../../utils/vless");
const { showPage } = require("../../../utils/scene-ui");

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

module.exports = async (ctx) => {
  const { id: chatId } = getUserPersonalDataFromContext(ctx);
  const user = await usersConnector.getUserByChatId(chatId);

  if (!user?.chatId) {
    await showPage(
      ctx,
      "Вы пока что не зарегистрированы в системе, пройдите регистрацию",
    );
    return;
  }

  if (user.isVless) {
    const connectionString = await getVlessConnectionString(
      user.phone,
      user?.serverPrefix ?? "",
    );

    await showPage(
      ctx,
      "Для подключения скопируйте строку ниже, нажав на неё, и следуйте нужной инструкции\n\n" +
        `<code>${escapeHtml(connectionString)}</code>`,
      {
        parse_mode: "HTML",
        ...Markup.inlineKeyboard([
          [
            Markup.button.callback(
              "iPhone (Macbook)",
              CALLBACK_QUERY_DATA.instructionsIosVless,
            ),
            Markup.button.callback(
              "Android",
              CALLBACK_QUERY_DATA.instructionsAndroidVless,
            ),
          ],
          [
            Markup.button.callback(
              "Windows",
              CALLBACK_QUERY_DATA.instructionsWindowsVless,
            ),
            Markup.button.callback(
              "Keenetic",
              CALLBACK_QUERY_DATA.instructionsKeeneticVless,
            ),
          ],
        ]),
      },
    );
    return;
  }

  const linkRows = [];
  if (IOS_INSTRUCTIONS_LINK) {
    linkRows.push([Markup.button.url("IOS (Apple)", IOS_INSTRUCTIONS_LINK)]);
  }
  if (ANDROID_INSTRUCTIONS_LINK) {
    linkRows.push([Markup.button.url("Android", ANDROID_INSTRUCTIONS_LINK)]);
  }

  await showPage(
    ctx,
    "Логин и пароль ниже копируются по клику\n\n" +
      `логин: <code>${escapeHtml(user?.phone ?? "")}</code>\n` +
      `пароль: <code>${escapeHtml(user?.password ?? "")}</code>`,
    {
      parse_mode: "HTML",
      ...Markup.inlineKeyboard(linkRows),
    },
  );
};
