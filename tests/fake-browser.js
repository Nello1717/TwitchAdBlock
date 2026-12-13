'use strict';

const vm = require('vm');

// Just enough of a browser page on twitch.tv to run the script in a vm context.
//   storage       - Map backing localStorage
//   querySelector - document.querySelector implementation (default: finds nothing)
//   intervals     - array that collects { callback, ms } for every setInterval, so tests can run them by hand
function fakeBrowserGlobals({ storage = new Map(), querySelector = () => null, intervals = null } = {}) {
    const location = { hostname: 'www.twitch.tv', href: 'https://www.twitch.tv/somechannel', pathname: '/somechannel' };
    const noop = () => {};
    const sandbox = {
        console: { log: noop, warn: noop, error: noop },
        location,
        navigator: { userAgent: 'fake-browser' },
        document: { location, addEventListener: noop, querySelector, querySelectorAll: () => [], getElementsByTagName: () => [] },
        localStorage: { getItem: (key) => (storage.has(key) ? storage.get(key) : null), setItem: (key, value) => storage.set(key, String(value)), removeItem: (key) => storage.delete(key) },
        fetch: async () => ({}),
        Worker: class Worker {},
        XMLHttpRequest: class XMLHttpRequest { open() {} },
        URL,
        Blob,
        setTimeout,
        clearTimeout,
        setInterval: (callback, ms) => (intervals ? intervals.push({ callback, ms }) : 0),
        clearInterval: noop,
    };
    const context = vm.createContext(sandbox);
    vm.runInContext('var window = globalThis; var top = globalThis;', context);
    return context;
}

module.exports = { fakeBrowserGlobals };
