import globals from 'globals'
import ts from 'typescript-eslint'
export default [{
  files: ['src/**/*.{js,jsx}'],
  languageOptions: { globals: globals.browser, parserOptions: { ecmaFeatures: { jsx: true } } },
  rules: {
    'no-undef': 'error',
    'no-dupe-keys': 'error',
    'no-unreachable': 'error',
    'no-duplicate-imports': 'error',
    'no-debugger': 'error',
  },
},{
 files:['fleetops/src/**/*.{ts,tsx}'],
 languageOptions:{parser:ts.parser,parserOptions:{ecmaFeatures:{jsx:true}}},
 plugins:{'@typescript-eslint':ts.plugin},
 rules:{'@typescript-eslint/no-unused-vars':['error',{args:'none',caughtErrors:'none'}],'no-duplicate-imports':['error',{allowSeparateTypeImports:true}],'no-debugger':'error'}
},{
 files:['fleetops/src/**/*.tsx'],
 rules:{'no-restricted-globals':['error','localStorage','sessionStorage','fetch','XMLHttpRequest','indexedDB'],
 'no-restricted-imports':['error',{patterns:[{group:['**/services/api/*'],message:'Use the application query adapter.'}]}]}
},{
 files:['fleetops/src/services/api/*.ts'],
 rules:{'@typescript-eslint/no-explicit-any':'error','@typescript-eslint/no-non-null-assertion':'error'}
}]
