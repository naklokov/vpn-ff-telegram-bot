const { usersConnector } = require("../../server");
const { getUserPersonalDataFromContext } = require("../../utils/common");
const { showPage } = require("../../utils/scene-ui");
const { buildRegistrationUrl } = require("../../utils/registration-link");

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

  const referralUrl = buildRegistrationUrl({
    referralUserLogin: String(user.phone).replace(/\D/g, ""),
  });

  await showPage(
    ctx,
    "Перешли ссылку ниже другому человеку и получи бонусные дни ВПН!\n\n" +
      "Если зарегистрированный по ссылке пользователь оплатит подписку, ты автоматически получишь бонус за <b>каждый</b> его платёж:\n\n" +
      "• оплата на 1 месяц — <b>2 дня</b>\n" +
      "• оплата на 3 месяца — <b>5 дней</b>\n" +
      "• оплата на 6 месяцев — <b>9 дней</b>\n\n" +
      `Отправь ссылку ниже другому человеку 👇👇👇\n<a href="${referralUrl}">${referralUrl}</a>`,
    {
      parse_mode: "HTML",
      link_preview_options: { is_disabled: false },
    },
  );
};
