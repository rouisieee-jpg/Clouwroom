/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-7e5eb42b'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "a11f208b414637be97e1992662df1a2c"
  }, {
    "url": "pwa-512x512.png",
    "revision": "a6fcaabe6569e9469f1a663f9560838d"
  }, {
    "url": "pwa-192x192.png",
    "revision": "6a9204a5f9c495352b04113838ba20ed"
  }, {
    "url": "index.html",
    "revision": "3674b034b1fcc8b6d46b72b1f18f2b1c"
  }, {
    "url": "icon.svg",
    "revision": "aab4abe2f9f9429fb0c503569c5d2031"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "201c5c7ce01cd311efbc17461fd8269f"
  }, {
    "url": "assets/index-Cv1b1ARZ.js",
    "revision": null
  }, {
    "url": "assets/index-CuM-AIm7.css",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "201c5c7ce01cd311efbc17461fd8269f"
  }, {
    "url": "icon.svg",
    "revision": "aab4abe2f9f9429fb0c503569c5d2031"
  }, {
    "url": "pwa-192x192.png",
    "revision": "6a9204a5f9c495352b04113838ba20ed"
  }, {
    "url": "pwa-512x512.png",
    "revision": "a6fcaabe6569e9469f1a663f9560838d"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "a11f208b414637be97e1992662df1a2c"
  }, {
    "url": "manifest.webmanifest",
    "revision": "603e0eb9b75add813ad4f1a646e70aad"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//, /^\/ws/]
  }));

}));
