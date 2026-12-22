const { Markup } = require("telegraf");
const { CALLBACK_QUERY_DATA } = require("../../../constants");
const { usersConnector } = require("../../../server");
const { getUserPersonalDataFromContext } = require("../../../utils/common");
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

  await showPage(
    ctx,
    "<b>Данные для входа</b> (копируются по клику)\n" +
      `- Ваш логин: <code>${escapeHtml(user.phone)}</code>\n` +
      `- Ваш пароль: <code>${escapeHtml(user.password)}</code>\n\n` +
      "Инструкции по подключению VPN IPSEC",
    {
      parse_mode: "HTML",
      ...Markup.inlineKeyboard([
        [
          Markup.button.callback("iOS", CALLBACK_QUERY_DATA.instructionsIosIpsec),
          Markup.button.callback(
            "Android",
            CALLBACK_QUERY_DATA.instructionsAndroidIpsec,
          ),
        ],
      ]),
    },
  );
};
