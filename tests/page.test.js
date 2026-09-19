'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { fakeBrowserGlobals } = require('./fake-browser');

const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'twitch-adblock-hq.user.js'), 'utf8');

function fakeButton(fiber) {
    const button = { disabled: false, clicks: 0, click() { this.clicks++; } };
    if (fiber) button['__reactFiber$abc123'] = fiber;
    return button;
}

// Runs the page script with the given points summary under the chat. Returns a function that runs the bonus check.
function runPage(summary, settings) {
    const intervals = [];
    const storage = new Map(settings ? [['twitchAdBlockHQ.settings', JSON.stringify(settings)]] : []);
    const querySelector = (selector) => (selector.includes('community-points-summary') ? summary : null);
    vm.runInContext(SOURCE, fakeBrowserGlobals({ storage, querySelector, intervals }));
    const checks = intervals.filter((interval) => interval.ms === 5000);
    assert.equal(checks.length, 1, 'one bonus check timer');
    return () => checks[0].callback();
}

// Twitch's classic chat layout: the button holds an icon with the class claimable-bonus__icon.
function classicSummary(button) {
    const icon = { closest: (selector) => (selector === 'button' ? button : null) };
    return { querySelector: (selector) => (button && selector === '.claimable-bonus__icon' ? icon : null), querySelectorAll: () => (button ? [button] : []) };
}

// Twitch's newer chat layout: no class, but the button sits inside the claim component (found through React).
function oneChatSummary(claim) {
    const claimer = { getClaim: () => claim, props: { claimCommunityPoints() {} } };
    const balance = fakeButton({ stateNode: null, return: { stateNode: { props: {} }, return: null } });
    const claimButton = fakeButton({ stateNode: null, return: { stateNode: {}, return: { stateNode: claimer, return: null } } });
    return { balance, claimButton, summary: { querySelector: () => null, querySelectorAll: () => [balance, claimButton] } };
}

test('clicks the channel points bonus button once it appears, without clicking it repeatedly', () => {
    const button = fakeButton();
    const check = runPage(classicSummary(button));
    check();
    assert.equal(button.clicks, 1);
    check();
    assert.equal(button.clicks, 1, 'waits before trying again');
});

test('leaves the bonus alone when autoClaimBonus is off or the button is disabled', () => {
    const off = fakeButton();
    runPage(classicSummary(off), { autoClaimBonus: false })();
    assert.equal(off.clicks, 0);

    const busy = fakeButton();
    busy.disabled = true;
    runPage(classicSummary(busy))();
    assert.equal(busy.clicks, 0);

    runPage(classicSummary(null))(); // no bonus available: nothing to do, no error
});

test('finds the bonus button in the newer chat layout through the claim component', () => {
    const available = oneChatSummary({ id: 'claim-1' });
    runPage(available.summary)();
    assert.equal(available.claimButton.clicks, 1);
    assert.equal(available.balance.clicks, 0, 'the points balance button is not clicked');

    const none = oneChatSummary(null);
    runPage(none.summary)();
    assert.equal(none.claimButton.clicks + none.balance.clicks, 0, 'nothing clicked without an available claim');
});
