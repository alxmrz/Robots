import js from "@eslint/js";
import tseslint from "typescript-eslint";
import vue from "eslint-plugin-vue";
import jest from "eslint-plugin-jest";
import globals from "globals";

const COMPLEXITY_LIMIT = 2;

const DOMAIN_FILES = [
  "src/ai/**/*.ts",
  "src/buildings/**/*.ts",
  "src/config/**/*.ts",
  "src/construction/**/*.ts",
  "src/core/**/*.ts",
  "src/economy/**/*.ts",
  "src/energy/**/*.ts",
  "src/god/**/*.ts",
  "src/libs/**/*.ts",
  "src/logistics/**/*.ts",
  "src/pathfinding/**/*.ts",
  "src/production/**/*.ts",
  "src/units/**/*.ts",
  "src/world/**/*.ts",
];

const DOMAIN_ENGINE_IMPORTS = {
  patterns: [
    {
      group: [
        "phaser",
        "phaser/*",
        "phaser4-rex-plugins",
        "phaser4-rex-plugins/*",
        "vue",
        "vue/*",
        "**/scene/*",
        "**/components/*",
      ],
      message: "Домен не импортирует Phaser, Vue и слой адаптеров.",
    },
  ],
};

const SHARED_RULES = {
  complexity: ["error", COMPLEXITY_LIMIT],
  "no-console": "error",
  eqeqeq: ["error", "always"],
  "no-var": "error",
  "prefer-const": "error",
  "@typescript-eslint/explicit-member-accessibility": ["error", { accessibility: "explicit" }],
  "@typescript-eslint/no-explicit-any": "error",
  "@typescript-eslint/consistent-type-imports": "error",
  "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
};

export default tseslint.config(
  {
    ignores: ["dist/**", "coverage/**", "node_modules/**", "openspec/**"],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...vue.configs["flat/recommended"],
  {
    files: ["src/**/*.ts", "src/**/*.vue"],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      ...SHARED_RULES,
      "@typescript-eslint/explicit-module-boundary-types": "error",
      "@typescript-eslint/no-non-null-assertion": "warn",
    },
  },
  {
    files: ["src/**/*.vue"],
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
      },
    },
    rules: {
      "vue/block-lang": ["error", { script: { lang: "ts", required: true, allowNoLang: false } }],
      "vue/component-api-style": ["error", ["script-setup"]],
    },
  },
  {
    files: DOMAIN_FILES,
    rules: {
      "no-restricted-imports": ["error", DOMAIN_ENGINE_IMPORTS],
    },
  },
  {
    files: ["src/ai/**/*.ts", "src/god/**/*.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name='getMap']",
          message: "Домен не запрашивает карту: используйте узкий контракт мира.",
        },
      ],
    },
  },
  {
    files: ["src/**/*.js", "src/**/*.jsx", "tests/**/*.js", "tests/**/*.jsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        { selector: "Program", message: "JavaScript-модули запрещены: только .ts/.tsx." },
      ],
    },
  },
  {
    files: ["tests/**/*.ts"],
    ...jest.configs["flat/recommended"],
    languageOptions: {
      globals: { ...globals.node, ...globals.jest },
    },
    rules: {
      ...jest.configs["flat/recommended"].rules,
      ...SHARED_RULES,
    },
  },
  {
    files: ["webpack.config.js", "babel.config.js"],
    languageOptions: {
      sourceType: "commonjs",
      globals: globals.node,
    },
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
  {
    files: ["tests/unit/main.test.ts"],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
);
