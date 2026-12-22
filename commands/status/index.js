const dayjs = require("dayjs");
const { usersConnector } = require("../../server");
const { getUserPersonalDataFromContext } = require("../../utils/common");
const { showPage } = require("../../utils/scene-ui");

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

  const statusText = user.isActive ? "🟢 Активен" : "🔴 Не активен";
  const expiredDateText = `Дата окончания оплаченного периода: ${dayjs(
    user.expiredDate,
  ).format("DD.MM.YYYY")}`;

  await showPage(
    ctx,
    "*Инструкции по подключению*\n/instructions\n\n" +
      "*Состояние подключения*\n" +
      `- ${statusText}\n` +
      `- ${expiredDateText}`,
    { parse_mode: "Markdown" },
  );
};
