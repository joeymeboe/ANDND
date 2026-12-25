'use strict';
// V2 numeric vocabulary. The app never sends handler names or identifiers.
const stages={
 32:'launch',33:'lifecycle',34:'tap',35:'control',36:'display opportunity',37:'home',38:'settings',
 39:'updates',40:'link',41:'content',42:'creator',43:'growth',44:'appearance',45:'rules',
 46:'earlier saves',47:'recovery',48:'loading',49:'play',50:'journal',51:'inventory',52:'companion',
 53:'Ask the DM',54:'spells',55:'roll',56:'game log',57:'back',58:'map',59:'waypoint',60:'camera',
 61:'renderer',62:'combat',63:'object',64:'decision',65:'worker',66:'local save',67:'sync',
 68:'network',69:'diagnostics',70:'interrupted launch',71:'unknown surface',72:'storage',73:'audio',
 74:'exception',75:'gesture',76:'deferred input',77:'viewport',78:'draft',79:'desktop question',
 80:'input latency',81:'target',82:'editor',83:'worker reply',84:'WebView loaded',85:'activity resumed',86:'activity paused',87:'activity result',
 88:'dismiss banner',89:'update control',90:'update settings',91:'check update',92:'document picker',
 93:'install requested',94:'Android install settings',95:'installer opened',96:'update handoff failed'
};
const reasons={
 16:'no handler observed',17:'disabled',18:'handler entered',19:'display committed',20:'paint opportunity',
 21:'busy',22:'not offered',23:'pending acknowledgement',24:'replacement',25:'stop',26:'hidden',
 27:'visible',28:'exit',29:'restored',30:'unavailable',31:'storage failure',32:'worker failure',
 33:'transport failure',34:'invalid target',35:'native handoff',36:'interrupted before first frame',
 37:'repeated unhandled tap',38:'exception',39:'rejected promise',40:'cancelled gesture',
 41:'input dispatched',42:'gesture ended',43:'manual',44:'start',45:'finished',46:'late action',
 47:'local decision',48:'background sync',49:'read',50:'write',51:'unknown route',52:'stale view',
 53:'deferred timeout',54:'context lost',55:'context restored',56:'document ready',57:'changed',
 58:'download',59:'no visible result confirmed',60:'offered',61:'rejected by worker',62:'application reply'
};
module.exports={stages,reasons};

// Each row supplies the product owner, trace stages and a representative fixture.
// Data-only helpers share their caller's stage. No direct UI is inferred from a model.
const owners=[
 ['shell',[32,33,35,36,37,38,39,57,77],'diagnostics-input','campaign-app app-trace'],
 ['diagnostics',[69,74],'performance-delivery','walk-debug perf-delivery'],
 ['session',[46,47,48,49,50,51,52,53,64,66,79],'local-first-journey','session-ui house-choices43 legacy-recovery area'],
 ['creator',[42,43,44,45,78,82],'house-creator-ui-edition43','creator-ui characters player-content creator-origins creator-classes creator-gear carry-weight racial-feat10 creator-rules creator-martial43 creator-caster43 creator-spells43 creator-growth43 growth-ui advancement44 hero-appearance local-portraits party-ledger optional-rules optional-rules-ui build-imports build-import-source expanded-classes44'],
 ['rules',[54,62,64],'combat-hud','spell-data dm-rules tarocchi-deck44 pugilist44 mastermind44 mystic-orders10 mystic10 party73-effects magic-materials magic-directed magic-area magic-burst magic-draw magic-map-wire magic-map-render magic-player'],
 ['desktop',[40,67,68,79],'dm-link-ui','dm-link dm-link-ui zero-link44 party73-sync house-reports'],
 ['offline',[65,66,67,83],'offline-sync-worker','house-offline ../campaign/offline/worker'],
 ['content',[41],'overnight-packs-panel','content-packs/compat content-packs/install content-packs/panel'],
 ['table',[55,56,62,63,81],'combat-hud','roll-prompt roll-dice object-hud object-session combat-tracker combat-markers combat-overlay game-log combat-hud'],
 ['map',[58,59,60,61,75,76],'waypoint-snap','room-hero room-mesh room-memory room-distance room-orbit room-travel route-tree waypoint-tree world72-geometry minimap'],
 ['sound',[73],'overnight-scene-sound','speech-player scene-score scene-sound']
];
const nativeOwners=[
 ['WebView',[32,33,57,77,84,85,86,87],'MainActivity'],
 ['sampler',[33,69],'AndndPerf'],
 ['connection',[40,68],'DMFolder ZeroLink'],
 ['updates',[39,88,89,90,91,92,93,94,95,96],'UpdatePanel UpdateStream UpdateStore Inbox InstallerPolicy'],
 ['portraits',[44],'PortraitPicker PortraitRaster PortraitStore'],
 ['audio and motion',[55,73],'ShakeRoll SceneFocus'],
 ['legacy document bridges (unregistered in current campaign UI)',[],'BellDisk AreaDisk AreaDocuments'],
 ['Android replacement broadcast and content grants (outside WebView lifetime)',[],'Replaced UpdateFile']
];
Object.assign(module.exports,{owners,nativeOwners});
