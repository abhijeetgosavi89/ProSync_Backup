module.exports = {
  extends: ["eslint:recommended", "plugin:prettier/recommended"],
  rules: {
    "prettier/prettier": [
      "error",
      {
        semi: true,
        singleQuote: false,
        trailingComma: "es5",
        tabWidth: 2,
        printWidth: 80,
      },
    ],
    "padding-line-between-statements": [
      "error",
      { blankLine: "always", prev: "function", next: "*" },
      { blankLine: "never", prev: "function", next: "function" },
    ],
  },
};
