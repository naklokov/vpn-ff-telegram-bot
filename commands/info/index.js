const { getMarkdownContentSync } = require("../../utils/common");
const { showPage } = require("../../utils/scene-ui");
const path = require("path");

module.exports = async (ctx) => {
  const infoReplyContent = getMarkdownContentSync(
    path.dirname(__filename) + "/content.md",
  );

  await showPage(ctx, infoReplyContent, { parse_mode: "Markdown" });
};
