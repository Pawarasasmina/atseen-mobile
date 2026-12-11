const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const nativeNavigationStub = { useNativeNavigation: () => ({ openAppLink: async () => {}, nativeDestination: null }) };
function loadNativeNavigation(native, destinations = {}) {
  function compile(file, mockRequire) {
    const exports = {};
    const js = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8'), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    new Function('require', 'exports', js)(mockRequire, exports);
    return exports;
  }
  const routes = compile('utils/nativeRoutes.ts', require);
  return { ...routes, ...compile('components/NativeNavigation.tsx', id => {
    if (destinations[id]) return destinations[id];
    if (id === 'react-native') return native;
    if (id === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView' };
    if (id === '../services/api') return { WEB_BASE_URL: 'https://example.test' };
    if (id === '../utils/creatorPreview') return { creatorPreviewSession: { read: () => false, write() {} } };
    if (id === '../utils/nativeRoutes') return routes;
    if (id === 'react' || id === 'react/jsx-runtime') return require(id);
    return new Proxy({}, { get: (_, name) => String(name) });
  }) };
}
module.exports = { loadNativeNavigation, nativeNavigationStub };
