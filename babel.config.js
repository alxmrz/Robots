module.exports = {
  presets: [
    ['@babel/preset-env', {targets: {node: 'current'}}],
    // `allExtensions` lets the preset parse TypeScript that `vue-loader` copies
    // into `.vue` template render functions; without it Babel only trusts `.ts`.
    ['@babel/preset-typescript', {allExtensions: true}],
  ],
};
