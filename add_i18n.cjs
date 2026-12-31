const fs = require('fs');
const file = 'src/game/i18n.ts';
let code = fs.readFileSync(file, 'utf8');

const infoSnippet = `    infoTitle: 'Buna Bolt Info',
    infoTabOverview: 'Overview',
    infoTabInfo: 'Info',
    infoTabCredits: 'Credits',
    infoTabLegal: 'Legal',
    infoTabSupport: 'Support',
    infoSec1Title: 'Game Overview',
    infoSec1Text1: 'Buna Bolt is an Addis Ababa street runner game featuring secret coffee heists, auntie chases, obstacles, and rewards.',
    infoSec1Text2: '',
    infoSec1Text3: '',
    infoSec2Title: 'How to Play',
    infoSec2Li1: 'Swipe or arrow keys to switch lanes, jump, and slide under obstacles.',
    infoSec2Li2: 'Collect Sini cups and Rekebots during your runs.',
    infoSec2Li3: 'Grab free Agelgel powerups to boost your run.',
    infoSec2Li4: 'Use Rekebots for Save Me! revives (1-2-4-8-16, max 5 per run).',
    infoSec2Li5: 'Scores sync immediately to the leaderboard upon run completion.',
    infoSec3Title: 'Changelog / What is New',
    infoSec4Title: 'Game Version / Build',
    infoSec5Title: 'Player / Support ID',
    infoSec5Desc: 'Share this ID when requesting support or syncing accounts.',
    infoCopyId: 'Copy ID',
    infoCopied: 'Copied',
    infoSelectId: 'Select ID',
    infoSec6Title: 'Core Development Team',
    infoSec7Title: 'Special Thanks',
    infoSec7Text: 'Thank you to our early testers, community, mentors, and contributors.',
    infoSec8Title: 'Third-Party & Open Source Licenses',
    infoSec9Title: 'Copyright & Trademark Notices',
    infoSec9Text: 'Original music, visual identity, coffee ceremony character art, and game code are copyrighted.',
    infoSec10Title: 'Terms of Service / EULA',
    infoSec10Text: 'Play fairly, respect other players on leaderboards, and do not tamper with score submissions.',
    infoSec10Link: 'View Full Terms',
    infoSec11Title: 'Privacy Policy',
    infoSec11Text: 'Buna Bolt stores your selected profile, avatar, progress (Sini, Rekebots, missions), and high scores.',
    infoSec12Title: 'Age Rating & Content Warnings',
    infoSec12Text: 'Rated for general audiences.',
    infoSec13Title: 'Help / FAQ',
    infoSec14Title: 'Get Support / Report Bug',
    infoSec14Text1: 'Contact support via',
    infoSec14Text2: 'and attach the bug template below.',
    infoCopyBugTemplate: 'Copy Bug Report Template',
    infoBugTemplateCopied: 'Bug Template Copied',
    infoCopyUnavailable: 'Copy unavailable',`;

const langs = ['es', 'fr', 'de', 'ru', 'zh', 'ar'];
for (const lang of langs) {
  // match lang: { ... telegramGateHint: '...' ... } specifically for that lang
  const regex = new RegExp(`(${lang}:\\s*\\{[^}]*telegramGateHint:[^\\n]+\\n)`, 's');
  if (regex.test(code)) {
    code = code.replace(regex, `$1${infoSnippet}\n`);
    console.log(`Added info keys to ${lang}`);
  } else {
    console.log(`Could not match ${lang}`);
  }
}

fs.writeFileSync(file, code, 'utf8');
console.log('Successfully updated i18n.ts');
