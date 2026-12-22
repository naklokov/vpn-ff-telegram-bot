const screens = new Map();
const histories = new Map();

const keyOf = (chatId) => String(chatId);

const getScreen = (chatId) => screens.get(keyOf(chatId));

const setScreen = (chatId, messageId, page) => {
  screens.set(keyOf(chatId), { messageId, pinnedToTail: true, page });
};

const markScreenStale = (chatId) => {
  if (!chatId) {
    return;
  }

  const screen = screens.get(keyOf(chatId));
  if (screen) {
    screen.pinnedToTail = false;
  }
};

const clearScreen = (chatId) => {
  screens.delete(keyOf(chatId));
};

const rememberPage = (chatId, page) => {
  const key = keyOf(chatId);
  const history = histories.get(key) ?? [];
  history.push(page);
  histories.set(key, history.slice(-20));
};

const popPage = (chatId) => histories.get(keyOf(chatId))?.pop();
const clearHistory = (chatId) => histories.delete(keyOf(chatId));

module.exports = {
  getScreen,
  setScreen,
  markScreenStale,
  clearScreen,
  rememberPage,
  popPage,
  clearHistory,
};
