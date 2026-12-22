const { DEVELOPER_CONTACT } = require("../../constants");
const { usersConnector } = require("../../server");
const { getUserPersonalDataFromContext } = require("../../utils/common");
const { showPage } = require("../../utils/scene-ui");

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

module.exports = async (ctx) => {
  const { id: chatId } = getUserPersonalDataFromContext(ctx);
  const dbUser = await usersConnector.getUserByChatId(chatId);

  const article =
    "Если возникли проблемы с подключением VPN, посмотрите статью:\n" +
    "https://naklokov.yonote.ru/share/95d8eb4c-7478-40a4-a674-d69429c7eb6a\n\n";

  const contact = `Если проблема не решена, напишите нам 👉 ${DEVELOPER_CONTACT}`;

  const loginLine = dbUser?.phone
    ? `\n\nДля оперативного решения сразу укажите логин <code>${escapeHtml(dbUser.phone)}</code> и устройство, на котором используете VPN.`
    : "";

  await showPage(
    ctx,
    `${dbUser ? article : ""}${contact}${loginLine}`,
    { parse_mode: "HTML", link_preview_options: { is_disabled: true } },
  );
};
