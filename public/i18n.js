// 中英文案。原則：句子短、語氣克制、不誇大。
// 頁面元素用 data-i18n（純文字）、data-i18n-html（含 <br>）、data-i18n-ph（placeholder）、data-i18n-aria（aria-label）。
export const BOTS = [
  {
    zh: { part: '光學感測', where: '頭部 · 光學感測器', name: '視覺模組',
      desc: '持續掃描環境，把原始訊號整理成結構化的觀察紀錄，每一筆資料都標明來源與時間戳。',
      safe: '只做感測，不傳送指令' },
    en: { part: 'Optical Array', where: 'Head · Optical sensor', name: 'Vision Module',
      desc: 'Continuously scans the environment and organises raw signals into structured observation records, with every entry sourced and timestamped.',
      safe: 'Sensing only. Issues no commands.' },
  },
  {
    zh: { part: '執行核心', where: '胸腔 · 執行核心', name: '核心模組',
      desc: '接收來自視覺模組的指令佇列，依優先序排程並執行，同時監控每一步的完成狀態與錯誤邊界。',
      safe: '每一個動作，都需要來自上層的授權' },
    en: { part: 'Execution Core', where: 'Chest · Execution core', name: 'Core Module',
      desc: 'Receives the command queue from the Vision Module, schedules and executes tasks by priority, and monitors completion status and error boundaries at each step.',
      safe: 'Every action requires authorisation from an upstream source.' },
  },
  {
    zh: { part: '記憶陣列', where: '腹腔 · 記憶陣列', name: '記憶模組',
      desc: '記錄歷次執行結果，建立可查詢的操作日誌，並為核心模組提供歷史比對基準。',
      safe: '只做讀寫，不主動發起外部請求' },
    en: { part: 'Memory Bank', where: 'Abdomen · Memory bank', name: 'Memory Module',
      desc: 'Logs the outcome of every execution run, builds a queryable operation journal, and supplies the Core Module with historical benchmarks for comparison.',
      safe: 'Read/write only. Never initiates external requests.' },
  },
  {
    zh: { part: '雷達單元', where: '背部 · 雷達單元', name: '動作模組',
      desc: '根據核心模組的指令驅動四肢與關節，把抽象動作序列轉化為精確的物理位移。',
      safe: '動作範圍受硬體行程限制，不可超出預設邊界' },
    en: { part: 'Radar Unit', where: 'Back · Radar unit', name: 'Motion Module',
      desc: 'Drives limbs and joints on instruction from the Core Module, translating abstract action sequences into precise physical displacements.',
      safe: 'Movement range is bounded by hardware limits and cannot exceed preset thresholds.' },
  },
];

export const STR = {
  zh: {
    'doc.title': 'BT-4 · 四種能力，一具機身',
    'doc.playTitle': 'BT-4 · 試玩',
    'nav.modules': '模組', 'nav.xray': '透視', 'nav.teardown': '拆解', 'nav.specs': '規格', 'nav.play': '試玩',
    'cta.notify': '上架通知',
    'hero.label': '四種能力 · 一具機身',
    'hero.sub': '感測、執行、記憶、動作，<br>各司其職，同在一身。',
    'hero.note': '拖曳旋轉',
    'mod.safe': '安全邊界',
    'xray.label': '透視',
    'xray.title': '外殼之下，<br>每一個零件都真實存在。',
    'xray.body': '骨架、關節、管線與四個模組，各自獨立建模。這不是一張渲染圖，而是一台可以拆開的機器。',
    'tear.label': '拆解',
    'tear.body': '繼續向下，零件依序分離。',
    'play.label': '親手體驗',
    'play.title': '親手，<br>把它拆開。',
    'play.body': '切換燈光與光色、透視外殼、一件件分離零件。四個模組，任你細看。',
    'play.cta': '進入試玩',
    'specs.title': '四個模組，一具機身',
    'specs.no': 'No.', 'specs.module': '模組', 'specs.what': '功能', 'specs.safe': '安全邊界',
    'specs.note': '每個模組各司其職，協同運作。',
    'notify.label': '上架通知',
    'notify.title': '下一個模組上架時，<br>第一時間通知你。',
    'notify.ph': '電子郵件', 'notify.btn': '通知我',
    'notify.fine': '僅用於上架通知。',
    'notify.ok': '已登記。下一個模組上架時通知你。', 'notify.sending': '送出中…', 'notify.err': '暫時無法送出，請稍後再試。', 'notify.bad': '電子郵件格式似乎不正確。',
    'foot.disc': 'BT-4 萬聖節版是展示用的樣品模型。',
    // 試玩頁
    'pl.back': '返回', 'pl.title': '試玩',
    'pl.tab.light': '燈光', 'pl.tab.xray': '透視', 'pl.tab.tear': '拆解', 'pl.tab.mod': '模組',
    'pl.scene': '場景', 'pl.angle': '主燈角度', 'pl.glow': '光色', 'pl.pulse': '模組脈動',
    'pl.l.pumpkin': '南瓜之夜', 'pl.l.studio': '攝影棚', 'pl.l.showroom': '白色展廳', 'pl.l.dusk': '暮光', 'pl.l.spot': '暗場聚光',
    'pl.g.pumpkin': '南瓜橙', 'pl.g.witch': '巫紫', 'pl.g.toxic': '毒綠', 'pl.g.moon': '月光',
    'pl.xray': '外殼透明度', 'pl.tear': '分離程度', 'pl.auto': '自動演示', 'pl.stop': '停止',
    'pl.reset': '重設視角', 'pl.spin': '自動旋轉',
    'pl.hint': '拖曳旋轉 · 滾輪或雙指縮放 · 點模組查看',
    'pl.parts': '已分離', 'pl.core': '核心轉速',
    'pl.on': '開', 'pl.off': '關',
  },
  en: {
    'doc.title': 'BT-4 · Four disciplines, one chassis',
    'doc.playTitle': 'BT-4 · Play',
    'nav.modules': 'Modules', 'nav.xray': 'X-Ray', 'nav.teardown': 'Teardown', 'nav.specs': 'Specs', 'nav.play': 'Play',
    'cta.notify': 'Get notified',
    'hero.label': 'Four disciplines · One chassis',
    'hero.sub': 'Vision. Core. Memory. Motion.<br>Four roles, one body.',
    'hero.note': 'Drag to rotate',
    'mod.safe': 'Safeguard',
    'xray.label': 'See inside',
    'xray.title': 'Beneath the shell,<br>every part is real.',
    'xray.body': 'Frame, joints, conduits and four modules, each modelled on its own. Not a render, but a machine you can take apart.',
    'tear.label': 'Part by part',
    'tear.body': 'Keep scrolling. Parts release in sequence.',
    'play.label': 'Hands-on',
    'play.title': 'Take it apart<br>yourself.',
    'play.body': 'Change the light and its colour, see through the shell, release every part. Four modules, up close.',
    'play.cta': 'Enter Play',
    'specs.title': 'Four modules. One chassis.',
    'specs.no': 'No.', 'specs.module': 'Module', 'specs.what': 'Function', 'specs.safe': 'Safeguard',
    'specs.note': 'Each module serves a distinct role and operates in coordination.',
    'notify.label': 'Launch notice',
    'notify.title': 'Be the first to know<br>when the next module lands.',
    'notify.ph': 'Email address', 'notify.btn': 'Notify me',
    'notify.fine': 'Used only for launch notices.',
    'notify.ok': 'You\u2019re on the list. We\u2019ll write when the next module lands.', 'notify.sending': 'Sending\u2026', 'notify.err': 'Couldn\u2019t send just now. Please try again shortly.', 'notify.bad': 'That email address doesn\u2019t look right.',
    'foot.disc': 'BT-4 Haunted Edition is a showcase sample model.',
    'pl.back': 'Back', 'pl.title': 'Play',
    'pl.tab.light': 'Lighting', 'pl.tab.xray': 'X-Ray', 'pl.tab.tear': 'Teardown', 'pl.tab.mod': 'Modules',
    'pl.scene': 'Scene', 'pl.angle': 'Key light', 'pl.glow': 'Glow', 'pl.pulse': 'Module pulse',
    'pl.l.pumpkin': 'Pumpkin Night', 'pl.l.studio': 'Studio', 'pl.l.showroom': 'Showroom', 'pl.l.dusk': 'Dusk', 'pl.l.spot': 'Spotlight',
    'pl.g.pumpkin': 'Pumpkin', 'pl.g.witch': 'Witch purple', 'pl.g.toxic': 'Toxic green', 'pl.g.moon': 'Moon',
    'pl.xray': 'Shell opacity', 'pl.tear': 'Separation', 'pl.auto': 'Auto demo', 'pl.stop': 'Stop',
    'pl.reset': 'Reset view', 'pl.spin': 'Auto-rotate',
    'pl.hint': 'Drag to rotate · Scroll or pinch to zoom · Tap a module',
    'pl.parts': 'Released', 'pl.core': 'Core speed',
    'pl.on': 'On', 'pl.off': 'Off',
  },
};

// Bot-o-Lantern lab copy. One table of [key, zh, en] so both languages always have the same keys.
// Word lists (name.*) are '|'-separated and must keep equal lengths in zh and en.
const BOL = [
  ['doc.buildTitle', 'Bot-o-Lantern · 組裝台', 'Bot-o-Lantern · Assembly lab'],
  ['build.back', '返回', 'Back'],
  ['build.brand', '給你的 AI 機器人一個身體', 'Give your AI bot a body'],
  ['build.stage', '組裝台上的 3D 機器人，可在下方選擇零件', '3D bot on the assembly table. Choose parts below.'],
  ['build.tabs', '零件分類', 'Part categories'],
  ['build.tab.head', '頭', 'Head'], ['build.tab.body', '身體', 'Body'], ['build.tab.item', '手持', 'Item'],
  ['build.tab.color', '顏色', 'Colour'], ['build.tab.eye', '眼睛', 'Eyes'], ['build.tab.face', '表情', 'Face'],
  ['build.kind.pumpkin', '南瓜', 'Pumpkin'], ['build.kind.ghost', '幽靈', 'Ghost'], ['build.kind.bat', '蝙蝠', 'Bat'],
  ['build.item.0', '空手', 'Empty hand'], ['build.item.1', '南瓜的道具', 'Pumpkin prop'],
  ['build.item.2', '幽靈的道具', 'Ghost prop'], ['build.item.3', '蝙蝠的道具', 'Bat prop'],
  ['build.col.0', '原色', 'Original'], ['build.col.1', '南瓜橘', 'Pumpkin'], ['build.col.2', '女巫紫', 'Witch purple'],
  ['build.col.3', '月光', 'Moon'], ['build.col.4', '毒綠', 'Toxic green'], ['build.col.5', '夜紫', 'Night'],
  ['build.col.6', '莓紅', 'Berry'], ['build.col.7', '冷藍', 'Frost'],
  ['build.eye.0', '毒綠', 'Toxic green'], ['build.eye.1', '南瓜橘', 'Pumpkin'], ['build.eye.2', '女巫紫', 'Witch purple'],
  ['build.eye.3', '月光', 'Moon'], ['build.eye.4', '警示紅', 'Ember red'], ['build.eye.5', '冰藍', 'Ice blue'],
  ['build.eye.6', '琥珀', 'Amber'], ['build.eye.7', '燭白', 'Candle white'],
  ['build.face.0', '平靜', 'Calm'], ['build.face.1', '好奇', 'Curious'], ['build.face.2', '睏倦', 'Sleepy'], ['build.face.3', '自信', 'Bold'],
  ['lab.lever', '通電', 'Power on'],
  ['lab.leverHint', '拉下拉桿，讓它醒來', 'Pull the lever to wake it'],
  ['lab.lever.aria', '拉桿：通電並喚醒機器人', 'Lever: power on and wake the bot'],
  ['lab.mode.build', '組裝模式', 'Build mode'],
  ['lab.loading', '正在搬運零件', 'Fetching parts'],
  ['lab.err', '零件載入失敗，請重新整理頁面。', 'Parts failed to load. Please reload the page.'],
  ['lab.powering', '通電中', 'Powering on'],
  ['lab.awake', 'Bot-o-Lantern #{n} 醒了', 'Bot-o-Lantern #{n} is awake'],
  ['lab.changed', '已更新：{what}', 'Updated: {what}'],
  ['lab.serial', '序號', 'Serial'],
  ['lab.asleep', '休眠中', 'Asleep'],
  ['claim.title', '領養', 'Claim'], ['claim.serial', '序號', 'Serial'], ['claim.name', '名字', 'Name'],
  ['claim.tagline', '一句話', 'Tagline'], ['claim.tier', '稀有度', 'Tier'], ['claim.traits', '特徵', 'Traits'],
  ['claim.tier.common', '普通', 'Common'], ['claim.tier.rare', '稀有', 'Rare'], ['claim.tier.legendary', '傳說', 'Legendary'],
  ['name.pre.pumpkin', '燈籠|小橘|圓圓|暖暖|胖胖|火光', 'Lantern|Tangerine|Roundy|Ember|Chubby|Glow'],
  ['name.suf.pumpkin', '瓜瓜|南先生|籽籽|小燈|橘寶|果果', 'Gourd|Pip|Seed|Wick|Patch|Squash'],
  ['name.pre.ghost', '霧霧|輕輕|月夜|飄飄|靜靜|白白', 'Misty|Drift|Moonlit|Hush|Wisp|Pale'],
  ['name.suf.ghost', '幽幽|小影|布布|飄飄|影影|雲雲', 'Boo|Shade|Sheet|Whisper|Hover|Puff'],
  ['name.pre.bat', '夜夜|小翼|暗暗|星星|黑黑|軟軟', 'Midnight|Flap|Dusk|Starry|Inky|Fuzzy'],
  ['name.suf.bat', '蝠蝠|小爪|翼翼|耳耳|夜貓|絨絨', 'Wing|Claw|Squeak|Ears|Moth|Velvet'],
  ['name.tag', '今晚準備好上工|安靜地把事情做完|在黑暗裡也找得到答案|隨時待命的小幫手|膽子不大，但很可靠|陪你熬過每個夜晚',
    'Ready for tonight\u2019s shift|Quietly gets things done|Finds answers even in the dark|A helper always on call|Small nerve, big reliability|Keeps you company all night'],
  ['doc.verifyTitle', 'Bot-o-Lantern · 驗證碼', 'Bot-o-Lantern · Check code'],
  ['doc.embedTitle', 'Bot-o-Lantern', 'Bot-o-Lantern'],
  ['claim.card.aria', '領養卡', 'Claim card'],
  ['claim.hat', '帽子', 'Hat'], ['claim.hat.0', '無', 'None'], ['claim.hat.1', '女巫帽', 'Witch hat'],
  ['claim.av512', '頭像 512', 'Avatar 512'], ['claim.av1024', '頭像 1024', 'Avatar 1024'], ['claim.cover', '封面卡', 'Cover card'],
  ['claim.link', '複製連結', 'Copy link'], ['claim.embed', '複製嵌入碼', 'Copy embed'],
  ['claim.embedLabel', '嵌入碼（單行）', 'Embed snippet (one line)'],
  ['claim.edit', '回去修改', 'Edit'], ['claim.make', '做一隻自己的', 'Make your own'],
  ['claim.copied', '已複製', 'Copied'],
  ['claim.copyfail', '無法自動複製，請選取欄位內容後手動複製。', 'Could not copy automatically. Select the field and copy it by hand.'],
  ['claim.saved', '已儲存：{what}', 'Saved: {what}'],
  ['claim.tab', '無法直接下載，圖片已在新分頁開啟。', 'Download failed. The image opened in a new tab.'],
  ['claim.failed', '匯出失敗，請再試一次。', 'Export failed. Please try again.'],
  ['claim.check', '驗證碼', 'Check code'],
  ['claim.check.wait', '正在取得驗證碼…', 'Getting the check code…'],
  ['claim.check.off', '目前連不上驗證服務，匯出的圖片不附驗證碼。', 'The check service is unreachable, so exported images leave out the check code.'],
  ['claim.verify', '驗證這組碼', 'Verify this code'],
  ['claim.ready', '{name} 已就位', '{name} is ready'],
  ['verify.title', '驗證碼檢查', 'Check code'],
  ['verify.intro', '依網址中的序號與驗證碼重新計算並比對。', 'This page recomputes the check code from the link and compares it.'],
  ['verify.checking', '檢查中…', 'Checking…'],
  ['verify.ok', '驗證通過', 'Authentic'], ['verify.bad', '驗證不符', 'Not matching'],
  ['verify.off', '目前無法檢查，請稍後再試。', 'Can\u2019t check right now. Please try again shortly.'],
  ['verify.note', '驗證碼只能發現打錯或被改過的複本，不代表擁有權或原創來源。', 'A check code catches typos and edited copies. It is not proof of ownership or origin.'],
  ['verify.serial', '序號', 'Serial'], ['verify.build', '組裝碼', 'Build code'], ['verify.code', '驗證碼', 'Check code'],
  ['verify.none', '（無）', '(none)'],
  // showcase landing page (index.html)
  ['doc.landingTitle', 'Bot-o-Lantern · 給你的 AI 機器人一個身體', 'Bot-o-Lantern · Give your AI bot a body'],
  ['land.stage', '實驗室裡的 3D 機器人，隨捲動改變狀態', '3D bot in the lab, changing state as you scroll'],
  ['land.nav', '章節', 'Chapters'],
  ['land.cta', '開始組裝', 'Build yours'],
  ['land.h1', '給你的 AI<br>機器人<br>一個身體。', 'Give your<br>AI bot<br>a body.'],
  ['land.sub', '瘋狂科學家的實驗室。組裝一隻圓滾滾的 3D 機器人，拉下拉桿，帶它回家。', 'A mad-scientist lab for chunky 3D bots. Assemble one, pull the lever, take it home.'],
  ['land.free', '免費，不用註冊', 'Free. No account.'],
  ['land.cue', '向下捲動，一盞一盞開燈', 'Scroll to switch the lab on'],
  ['land.c0', '開場', 'Start'], ['land.c1', '標本', 'Specimens'], ['land.c2', '個人化', 'Make it yours'],
  ['land.c3', '拆解', 'Dissect'], ['land.c4', '帶回家', 'Take it home'], ['land.c5', '稀有度', 'Rarity'],
  ['land.1.t', '認識<br>這些標本。', 'Meet the<br>specimens.'],
  ['land.1.b', '南瓜、幽靈、蝙蝠。三個完整的角色，各有各的脾氣。', 'Pumpkin, ghost and bat. Three whole characters, each with a temper of its own.'],
  ['land.sp.pumpkin', '暖烘烘，圓滾滾，固執地開朗。', 'Warm, round, stubbornly cheerful.'],
  ['land.sp.ghost', '安靜，輕盈，永遠半透明。', 'Quiet, weightless, always half see-through.'],
  ['land.sp.bat', '耳朵很大，膽子很小，夜裡最機靈。', 'Big ears, small nerve, sharpest at night.'],
  ['land.2.t', '讓它<br>變成你的。', 'Make it<br>yours.'],
  ['land.2.b', '閃電叫醒它，接著換上三組精選配色與三種質感：果凍亮面、霧面黏土、夜光。同一隻機器人，不同的心情。', 'Lightning wakes it, then three curated palettes and three finishes take over: jelly gloss, vinyl matte, glow. Same bot, different mood.'],
  ['land.awake', '醒著，正在看你', 'Awake. Watching you.'],
  ['land.fin.jelly', '果凍亮面', 'Jelly gloss'], ['land.fin.vinyl', '霧面黏土', 'Vinyl matte'], ['land.fin.glow', '夜光', 'Glow'],
  ['land.3.t', '把它<br>拆開看看。', 'Open it<br>up.'],
  ['land.3.b', '頭、身體、手臂和手上拿的東西，各自飄開，附上說明。再切到幽靈視覺，看穿外殼。', 'Head, body, arms and whatever it holds drift apart, each with a note. Then switch to Ghost Vision and see through the shell.'],
  ['land.4.t', '它住在<br>你的螢幕裡。', 'It lives on<br>your screen.'],
  ['land.4.b', '桌面上的一個小視窗，直播畫面的一個角落。同一隻機器人，同一雙眼睛。', 'A small window on your desktop. A corner of your stream. Same bot, same eyes.'],
  ['land.m.desk', '桌面', 'Desktop'], ['land.m.stream', '直播', 'Stream'], ['land.m.live', '直播中', 'Live'],
  ['land.5.t', '有些會<br>變成金的。', 'Some come<br>out gold.'],
  ['land.5.b', '每個序號都會擲出自己的特徵。少數是傳說級，帶著調色盤做不出來的材質。', 'Every serial rolls its own traits. A few come out legendary, with a finish no colour picker can make.'],
  ['land.t.common', '任何配色的果凍、霧面或夜光。', 'Jelly, vinyl or glow, in any palette.'],
  ['land.t.rare', '少見的特徵組合。', 'Unusual trait combinations.'],
  ['land.t.legendary', '金色南瓜、全像幽靈、夜光蝙蝠。', 'Golden pumpkin, holographic ghost, glow-in-the-dark bat.'],
  ['land.end.t', '你的機器人<br>正在黑暗裡等你。', 'Your bot is<br>waiting in the dark.'],
  ['land.foot.a', '原創角色。免費使用，不需註冊。', 'Original characters. Free to use, no account.'],
  ['land.foot.legacy', 'BT-4，最初的原型', 'BT-4, the first prototype'],
  // dissect: controls, part names, fun spec lines (shared by the landing page and the lab)
  ['dx.btn', '拆開看', 'Dissect'], ['dx.back', '重新組裝', 'Reassemble'], ['dx.xray', '幽靈視覺', 'Ghost Vision'],
  ['dx.live.on', '零件已分開。點機器人即可重新組裝。', 'Parts floated apart. Click the bot to put it back together.'],
  ['dx.live.off', '已重新組裝。', 'Reassembled.'],
  ['dx.part.head', '頭', 'Head'], ['dx.part.body', '身體', 'Body'], ['dx.part.arms', '手臂', 'Arms'], ['dx.part.held', '手持物', 'Held item'],
  ['dx.spec.head.pumpkin', '南瓜皮層：87% 是籽，13% 是壞點子', 'Pumpkin cortex: 87% seeds, 13% bad ideas'],
  ['dx.spec.head.ghost', '幽靈皮層：94% 是霧氣，6% 是未了的心事', 'Ghost cortex: 94% mist, 6% unfinished business'],
  ['dx.spec.head.bat', '蝙蝠皮層：70% 是回聲，30% 是吱吱聲', 'Bat cortex: 70% echo, 30% squeak'],
  ['dx.spec.head.gold', '黃金皮層：24K，0% 壞點子', 'Gold cortex: 24 carat, 0% bad ideas'],
  ['dx.spec.body.pumpkin', '瓜身：98% 是外皮，2% 是濃湯', 'Gourd torso: 98% rind, 2% soup'],
  ['dx.spec.body.ghost', '布身：一條床單，沒有腿，沒有怨言', 'Sheet torso: one bedsheet, no legs, no complaints'],
  ['dx.spec.body.bat', '絨身：大半是絨毛，少部分是宵夜', 'Velvet torso: mostly fluff, a little midnight snack'],
  ['dx.spec.body.gold', '金身：比看起來重', 'Gold torso: heavier than it looks'],
  ['dx.spec.arms.pumpkin', '短手臂：只搆得到 12 公分，熱情不設限', 'Stub arms: 12 cm reach, unlimited enthusiasm'],
  ['dx.spec.arms.ghost', '雲霧手臂：牽得住手，抓不住怨氣', 'Wisp arms: can hold hands, cannot hold grudges'],
  ['dx.spec.arms.bat', '翅膀手臂：兩個關節，沒有飛行執照', 'Wing arms: two hinges, no flight licence'],
  ['dx.spec.arms.gold', '黃金手臂：握手要加價', 'Gold arms: handshakes cost extra'],
  ['dx.spec.held.1', '南瓜道具：摸起來暖暖的，純裝飾', 'Pumpkin prop: warm to the touch, fully decorative'],
  ['dx.spec.held.2', '幽靈道具：比一則傳聞還輕', 'Ghost prop: weighs less than a rumour'],
  ['dx.spec.held.3', '蝙蝠道具：調在很小的頻率', 'Bat prop: tuned to a very small frequency'],
];
for (const [k, zh, en] of BOL) { STR.zh[k] = zh; STR.en[k] = en; }

const KEY = 'bt4-lang';
const q = new URLSearchParams(location.search).get('lang');
let lang = q === 'en' || q === 'zh' ? q : (() => { try { return localStorage.getItem(KEY); } catch { return null; } })() || 'en'; // English is the default; a saved choice or ?lang= wins
if (lang !== 'zh' && lang !== 'en') lang = 'en';

export const t = (k) => STR[lang][k] ?? STR.en[k] ?? STR.zh[k] ?? k;
export const getLang = () => lang;
export const bot = (i) => ({ ...BOTS[i][lang] });

export function applyLang() {
  const root = document.documentElement;
  root.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  root.dataset.lang = lang;
  document.title = t({ play: 'doc.playTitle', build: 'doc.buildTitle', verify: 'doc.verifyTitle', embed: 'doc.embedTitle', landing: 'doc.landingTitle' }[document.body.dataset.mode] || 'doc.title');
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  document.querySelectorAll('.lang button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.lang === lang));
  document.dispatchEvent(new CustomEvent('langchange', { detail: lang }));
}
export function setLang(l) {
  if (l === lang) return;
  lang = l;
  try { localStorage.setItem(KEY, l); } catch { /* 私密模式存不了也沒關係 */ }
  applyLang();
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('.lang button');
  if (b) setLang(b.dataset.lang);
});
