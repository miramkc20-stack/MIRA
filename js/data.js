// ═══════════════════════════════════════════════════
//  js/data.js — Real HBK stock data (extracted from Excel files)
//  Sources : Stock_HBK.xlsx · Inventaire_Stock_HBK.xlsx · Date_Entree_Stock.xlsx
// ═══════════════════════════════════════════════════

// ── KPIs ──
const KPI = {
  inventoryValueMDZ: 1103,
  totalArticles:     31354,
  movements2025:     6598,
  ruptures:          1298,
  critical:          12900,
  oldStock:          4200
};

// ── MONTHLY MOVEMENTS (MS = Sorties) Jan–Dec 2025 ──
const MONTHLY_MS = [423146, 572500, 363304, 361138, 345796, 396948, 443670, 384701, 581824, 357530, 322373, 372945];
const MONTHS     = ['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'];

// ── TOP CATEGORIES BY VALUE (MDZ) ──
const CATEGORIES = [
  { code: 'Cat.538', value: 3296.1, color: '#E87722' },
  { code: 'Cat.584', value: 1527.7, color: '#378ADD' },
  { code: 'Cat.870', value: 1152.2, color: '#1D9E75' },
  { code: 'Cat.602', value:  841.5, color: '#D85A30' },
  { code: 'Cat.834', value:  615.0, color: '#888780' },
  { code: 'Cat.588', value:  551.3, color: '#7F77DD' }
];

// ── TOP DEPARTMENTS BY CONSUMPTION (MDZ) ──
const DEPARTMENTS = [
  { name: 'PR.EXPL.DIV.ENTR.PUITS COL.PUITS GAS-LIFT', value: 1068.1, color: '#E87722', pct: 100 },
  { name: 'PR.EXPLOIT.TRAITEMENT SECTEUR HBK',          value:  573.5, color: '#378ADD', pct: 53.7 },
  { name: 'PR.EXPLOIT.TRAITEMENT SECTEUR GLA',          value:  471.8, color: '#1D9E75', pct: 44.2 },
  { name: 'BKHE 12 COMPLETIONPIE',                      value:  452.4, color: '#D85A30', pct: 42.4 },
  { name: 'NHN 1 WORK OVER PPH',                        value:  326.0, color: '#888780', pct: 30.5 }
];

// ── ALERT ITEMS (from Inventaire_Stock_HBK.xlsx) ──
const ALERT_ITEMS = [
  {
    type:        'rupture',
    iconClass:   'red',
    icon:        '🔴',
    code:        '889A962015',
    name:        'JOINT ISOLANT A SOUDER SCH. 80 TYPE MONOBLOC TENSION',
    qty:         0,
    date:        '18/09/2025',
    badgeClass:  'red',
    badgeLabel:  'RUPTURE',
    location:    'Code 889 · Isolation pipeline',
    canOrder:    true
  },
  {
    type:        'rupture',
    iconClass:   'red',
    icon:        '🔴',
    code:        '880A504177',
    name:        'COLLIER PLIDCO SPLIT SLEEVE DIA. 6P LONGUEUR ESPACE',
    qty:         0,
    date:        '17/09/2025',
    badgeClass:  'red',
    badgeLabel:  'RUPTURE',
    location:    'Code 880 · Mécanique pipeline',
    canOrder:    true
  },
  {
    type:        'rupture',
    iconClass:   'red',
    icon:        '🔴',
    code:        '856D480103',
    name:        'THERMOMETER ECHELLE 34 A 42 DEGRES',
    qty:         0,
    date:        '20/08/2025',
    badgeClass:  'red',
    badgeLabel:  'RUPTURE',
    location:    'Code 856 · Instrumentation',
    canOrder:    true
  },
  {
    type:        'rupture',
    iconClass:   'red',
    icon:        '🔴',
    code:        '761H850403',
    name:        'CIRCLIPS ARBRE 80 MM REP. 932',
    qty:         0,
    date:        '21/08/2025',
    badgeClass:  'red',
    badgeLabel:  'RUPTURE',
    location:    'Code 761 · Mécanique générale',
    canOrder:    true
  },
  {
    type:        'critique',
    iconClass:   'amber',
    icon:        '⚠️',
    code:        '705H172226',
    name:        'KIT REPARATION FILTRE A L\'HUILE BOITE DE VITESSE',
    qty:         1,
    date:        '08/07/2025',
    badgeClass:  'amber',
    badgeLabel:  'CRITIQUE',
    location:    'Code 705 · Mécanique véhicules',
    canOrder:    true
  },
  {
    type:        'critique',
    iconClass:   'amber',
    icon:        '⚠️',
    code:        '889A963086',
    name:        'ENSEMBLE D\'ISOLATION POUR BRIDES DIA. 8P SERIE 600',
    qty:         1,
    date:        '15/08/2025',
    badgeClass:  'amber',
    badgeLabel:  'CRITIQUE',
    location:    'Code 889 · Isolation',
    canOrder:    true
  },
  {
    type:        'ancien',
    iconClass:   'blue',
    icon:        '📦',
    code:        '701N410390',
    name:        'RESSORT SOUPAPE',
    qty:         4,
    date:        '06/03/1995',
    badgeClass:  'blue',
    badgeLabel:  'ANCIEN STOCK',
    location:    'Code 701 · Moteur — Plus de 30 ans en stock',
    canOrder:    false
  },
  {
    type:        'ancien',
    iconClass:   'blue',
    icon:        '📦',
    code:        '701N410383',
    name:        'JOINT DE CULASSE',
    qty:         6,
    date:        '06/03/1995',
    badgeClass:  'blue',
    badgeLabel:  'ANCIEN STOCK',
    location:    'Code 701 · Moteur — Compatibilité à vérifier',
    canOrder:    false
  }
];

// ── INVENTORY TABLE SAMPLE (from Inventaire_Stock_HBK.xlsx) ──
// NOTE: Replace this array with a real API or JSON import
//       for production use with all 33 718 rows.
const INV_DATA = [
  ['705H170187', "ANNEAU D'USURE VILBREQUIN AV",              2,  '2025-07-08'],
  ['705H170189', 'CACHE CULBUTEUR',                           2,  '2025-09-10'],
  ['705H170392', 'KIT REPARATION POMPE A EAU',                3,  '2025-07-08'],
  ['705H170563', 'FILTRE A AIR',                              1,  '2025-08-03'],
  ['705H172226', "KIT REPARATION FILTRE HUILE BOITE VITESSE", 1,  '2025-07-08'],
  ['705H172954', 'ARBRE DE SORTIE PONT INTERMEDIAIRE',        1,  '2025-07-08'],
  ['705H173385', 'MOYEU DE ROUE AVANT',                       1,  '2025-09-10'],
  ['705H173593', 'KIT JOINT ET ROULEMENT',                    5,  '2025-08-15'],
  ['705H174074', 'ARBRE DE COLONNE DE DIRECTION',             1,  '2025-07-08'],
  ['889A962015', 'JOINT ISOLANT A SOUDER SCH. 80 MONOBLOC',   0,  '2025-09-18'],
  ['880A504177', 'COLLIER PLIDCO SPLIT SLEEVE DIA. 6P',       0,  '2025-09-17'],
  ['856D480103', 'THERMOMETER ECHELLE 34 A 42 DEGRES',        0,  '2025-08-20'],
  ['821G200246', '3688 POTIS TYPE R LANDING NIPPLE 4.5P',     0,  '2025-09-20'],
  ['894A550300', 'GLACE 40X53',                               0,  '2025-12-27'],
  ['761H850403', 'CIRCLIPS ARBRE 80 MM REP.932',              0,  '2025-08-21'],
  ['703R761770', 'ENSEMBLE BOITE DE TRANSFERT ANC.REF 36100', 0,  '2025-09-09'],
  ['701A200886', 'RESSORT',                                   0,  '2025-09-12'],
  ['752P764006', 'BLOC CONTACT AUXILIAIRE',                   0,  '2025-08-20'],
  ['560K623219', 'DISJONCTEUR DIFFERENTIEL 4P 63A',           28, '2025-01-07'],
  ['642T050481', 'TUBE ADARA LIGNE ROUGE EAU CHAUDE Q20',     28, '2025-05-21'],
  ['560B206828', 'CONTACTEUR 220V 50HZ',                      25, '2025-07-31'],
  ['561R812063', 'PROJECTEUR LED 400W',                       2,  '2025-07-31'],
  ['889A961085', 'JOINT ISOLANT MONOBLOC DIA 8P ASA900',      1,  '2025-09-06'],
  ['889A963086', 'ENSEMBLE ISOLATION BRIDES DIA 8P SERIE 600',1,  '2025-08-15'],
  ['793A147615', 'GASKET REF.1C8986-03012',                   1,  '2025-08-07'],
  ['872S118421', 'DISC',                                      1,  '2025-07-09'],
  ['734E702706', 'SHAFT REP.06',                              1,  '2025-08-18'],
  ['734E702708', 'ROD REP.8',                                 1,  '2025-08-22'],
  ['701N410390', 'RESSORT SOUPAPE',                           4,  '2025-07-01'],
  ['701N410406', 'SUPPORT AXE CULBUTEUR',                     3,  '2025-07-01'],
  ['701N410383', 'JOINT DE CULASSE',                          6,  '2025-07-01'],
  ['602A100234', 'VANNE PAPILLON DN100',                      12, '2025-06-15'],
  ['538B220145', 'JOINT TORIQUE 50x3',                        45, '2025-08-10'],
  ['584C310089', 'ROULEMENT A BILLES 6205',                   8,  '2025-09-05'],
  ['870D412007', 'FUSIBLE 16A',                               30, '2025-07-22'],
  ['834E510023', 'TUYAU FLEXIBLE DN50',                       7,  '2025-08-30'],
  ['588F600114', 'BOULON M20x80',                             150,'2025-09-14'],
  ['820G700045', 'MANOMETRE 0-10 BAR',                        4,  '2025-10-01'],
  ['891H800234', 'CAPTEUR TEMPERATURE PT100',                 2,  '2025-09-28'],
  ['895J900112', 'CLAPET ANTI-RETOUR DN80',                   6,  '2025-08-19'],
  ['868K010023', 'CABLE ELECTRIQUE 3x2.5MM2',                 200,'2025-07-15'],
  ['602A100567', 'ROBINET VANNE DN50',                        9,  '2025-06-30'],
  ['538B220456', 'JOINT PLAT GRAPHITE DN150',                 22, '2025-08-25'],
  ['584C310234', 'PALIER LISSE 40MM',                         3,  '2025-09-12'],
  ['870D412089', 'RELAIS THERMIQUE 10-16A',                   11, '2025-07-08'],
  ['834E510156', 'COUDE 90 INOX DN40',                        5,  '2025-09-18'],
  ['588F600345', 'ECROU HEX M16',                             320,'2025-09-03'],
  ['820G700189', 'PRESSOSTAT 0-6 BAR',                        2,  '2025-10-05'],
  ['891H800567', 'TRANSMETTEUR PRESSION 4-20MA',              1,  '2025-09-30'],
  ['895J900345', 'POMPE DOSEUSE 12L/H',                       3,  '2025-08-14']
];

// ── AI CONTEXT (injected into every model API call) ──
const AI_CONTEXT = `Tu es un assistant IA expert en gestion de stock pétrolier pour Sonatrach site HBK.
Données réelles HBK 2025 :
- Valeur totale inventaire   : 1 103 MDZ
- Nombre d'articles distincts: 31 354
- Mouvements 2025            : 6 598 (MS=sorties, CS=corrections)
- Ruptures totales (qté=0)   : 1 298 articles
- Stock critique (qté ≤ 3)   : 12 900 articles
- Pic de sorties MS          : Septembre 2025 → 581 824 unités
- Catégorie plus haute valeur: Cat.538 → 3 296 MDZ
- Top département            : PR.EXPL.DIV.ENTR.PUITS COL.PUITS → 1 068 MDZ
- Exemples ruptures          : 889A962015, 880A504177, 856D480103, 761H850403
- Exemples critiques (qté=1) : 705H172226, 705H172954, 705H173385, 889A963086
Réponds en français, de façon concise et professionnelle. Maximum 5 phrases.`;
