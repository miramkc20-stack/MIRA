/**
 * mockData.js — Centralized mock dataset for the HBK demo backend.
 * Replace with DB queries in production.
 */

const KPI = {
  inventoryValueMDZ: 1103,
  totalArticles: 31354,
  movements2025: 6598,
  ruptures: 1298,
  critical: 12900,
  oldStock: 4200,
  lastUpdated: new Date().toISOString(),
};

const MONTHLY_MS = [423146, 572500, 363304, 361138, 345796, 396948, 443670, 384701, 581824, 357530, 322373, 372945];
const MONTHS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];

const CATEGORIES = [
  { code: 'Cat.538', value: 3296.1, color: '#E87722' },
  { code: 'Cat.584', value: 1527.7, color: '#378ADD' },
  { code: 'Cat.870', value: 1152.2, color: '#1D9E75' },
  { code: 'Cat.602', value: 841.5, color: '#D85A30' },
  { code: 'Cat.834', value: 615.0, color: '#888780' },
  { code: 'Cat.588', value: 551.3, color: '#7F77DD' },
];

const DEPARTMENTS = [
  { name: 'PR.EXPL.DIV.ENTR.PUITS COL.PUITS GAS-LIFT', value: 1068.1, pct: 100 },
  { name: 'PR.EXPLOIT.TRAITEMENT SECTEUR HBK', value: 573.5, pct: 53.7 },
  { name: 'PR.EXPLOIT.TRAITEMENT SECTEUR GLA', value: 471.8, pct: 44.2 },
  { name: 'BKHE 12 COMPLETIONPIE', value: 452.4, pct: 42.4 },
  { name: 'NHN 1 WORK OVER PPH', value: 326.0, pct: 30.5 },
];

const ALERT_ITEMS = [
  { id: 1, type: 'rupture', code: '889A962015', name: 'JOINT ISOLANT A SOUDER SCH. 80 TYPE MONOBLOC', qty: 0, date: '2025-09-18', location: 'Code 889 · Isolation pipeline', canOrder: true },
  { id: 2, type: 'rupture', code: '880A504177', name: 'COLLIER PLIDCO SPLIT SLEEVE DIA. 6P', qty: 0, date: '2025-09-17', location: 'Code 880 · Mécanique pipeline', canOrder: true },
  { id: 3, type: 'rupture', code: '856D480103', name: 'THERMOMETER ECHELLE 34 A 42 DEGRES', qty: 0, date: '2025-08-20', location: 'Code 856 · Instrumentation', canOrder: true },
  { id: 4, type: 'rupture', code: '761H850403', name: 'CIRCLIPS ARBRE 80 MM REP. 932', qty: 0, date: '2025-08-21', location: 'Code 761 · Mécanique générale', canOrder: true },
  { id: 5, type: 'critique', code: '705H172226', name: "KIT REPARATION FILTRE A L'HUILE BOITE DE VITESSE", qty: 1, date: '2025-07-08', location: 'Code 705 · Mécanique véhicules', canOrder: true },
  { id: 6, type: 'critique', code: '889A963086', name: "ENSEMBLE D'ISOLATION POUR BRIDES DIA. 8P SERIE 600", qty: 1, date: '2025-08-15', location: 'Code 889 · Isolation', canOrder: true },
  { id: 7, type: 'ancien', code: '701N410390', name: 'RESSORT SOUPAPE', qty: 4, date: '1995-03-06', location: 'Code 701 · Moteur', canOrder: false },
  { id: 8, type: 'ancien', code: '701N410383', name: 'JOINT DE CULASSE', qty: 6, date: '1995-03-06', location: 'Code 701 · Moteur', canOrder: false },
];

const INV_DATA = [
  ['705H170187', "ANNEAU D'USURE VILBREQUIN AV", 2, '2025-07-08'],
  ['705H170189', 'CACHE CULBUTEUR', 2, '2025-09-10'],
  ['705H170392', 'KIT REPARATION POMPE A EAU', 3, '2025-07-08'],
  ['705H170563', 'FILTRE A AIR', 1, '2025-08-03'],
  ['705H172226', "KIT REPARATION FILTRE HUILE BOITE VITESSE", 1, '2025-07-08'],
  ['705H172954', 'ARBRE DE SORTIE PONT INTERMEDIAIRE', 1, '2025-07-08'],
  ['705H173385', 'MOYEU DE ROUE AVANT', 1, '2025-09-10'],
  ['705H173593', 'KIT JOINT ET ROULEMENT', 5, '2025-08-15'],
  ['889A962015', 'JOINT ISOLANT A SOUDER SCH. 80 MONOBLOC', 0, '2025-09-18'],
  ['880A504177', 'COLLIER PLIDCO SPLIT SLEEVE DIA. 6P', 0, '2025-09-17'],
  ['856D480103', 'THERMOMETER ECHELLE 34 A 42 DEGRES', 0, '2025-08-20'],
  ['761H850403', 'CIRCLIPS ARBRE 80 MM REP.932', 0, '2025-08-21'],
  ['560K623219', 'DISJONCTEUR DIFFERENTIEL 4P 63A', 28, '2025-01-07'],
  ['642T050481', 'TUBE ADARA LIGNE ROUGE EAU CHAUDE Q20', 28, '2025-05-21'],
  ['560B206828', 'CONTACTEUR 220V 50HZ', 25, '2025-07-31'],
  ['889A961085', 'JOINT ISOLANT MONOBLOC DIA 8P ASA900', 1, '2025-09-06'],
  ['889A963086', 'ENSEMBLE ISOLATION BRIDES DIA 8P SERIE 600', 1, '2025-08-15'],
  ['538B220145', 'JOINT TORIQUE 50x3', 45, '2025-08-10'],
  ['584C310089', 'ROULEMENT A BILLES 6205', 8, '2025-09-05'],
  ['870D412007', 'FUSIBLE 16A', 30, '2025-07-22'],
  ['834E510023', 'TUYAU FLEXIBLE DN50', 7, '2025-08-30'],
  ['588F600114', 'BOULON M20x80', 150, '2025-09-14'],
  ['820G700045', 'MANOMETRE 0-10 BAR', 4, '2025-10-01'],
  ['891H800234', 'CAPTEUR TEMPERATURE PT100', 2, '2025-09-28'],
  ['868K010023', 'CABLE ELECTRIQUE 3x2.5MM2', 200, '2025-07-15'],
  ['602A100234', 'VANNE PAPILLON DN100', 12, '2025-06-15'],
  ['701N410390', 'RESSORT SOUPAPE', 4, '2025-07-01'],
  ['701N410383', 'JOINT DE CULASSE', 6, '2025-07-01'],
  ['588F600345', 'ECROU HEX M16', 320, '2025-09-03'],
  ['895J900345', 'POMPE DOSEUSE 12L/H', 3, '2025-08-14'],
];

const VALID_USERS = [
  { username: 'admin@sonatrach.dz', password: 'hbk2025', name: 'Admin HBK', role: 'Administrateur' },
  { username: 'mansouri@sonatrach.dz', password: 'stock2025', name: 'A. Mansouri', role: 'Responsable Stock' },
  { username: 'demo@sonatrach.dz', password: 'demo', name: 'Demo User', role: 'Lecteur' },
];

function getSimulatedAnswer(q) {
  const lq = (q || '').toLowerCase();
  if (lq.includes('rupture')) return 'Les 4 ruptures les plus critiques sont : 889A962015 (Joint isolant pipeline), 880A504177 (Collier Plidco), 856D480103 (Thermomètre instrumentation), 761H850403 (Circlips arbre). Une commande urgente est recommandée.';
  if (lq.includes('tendance')) return 'Pic de sorties en septembre 2025 (581 824 unités) et février (572 500). Creux en novembre (322 373). Anticiper une demande similaire pour Q1 2026.';
  if (lq.includes('catégorie') || lq.includes('categorie')) return 'Cat.538 représente 3 296 MDZ (29.9% du total). Cat.584 et Cat.870 suivent avec 1 527 et 1 152 MDZ. Ces 3 catégories concentrent 54% de la valeur stock.';
  if (lq.includes('2026') || lq.includes('recommandation')) return 'Recommandations Q1 2026 : 1) Commander les 1 298 articles en rupture. 2) Fixer des seuils minimum pour les 12 900 articles critiques. 3) Auditer les 4 200 articles anciens.';
  return 'Analyse HBK 2025 : stock valorisé à 1 103 MDZ avec 1 298 ruptures critiques. Le pic de sorties septembre 2025 (581 824 unités) exige une planification proactive pour Q1 2026.';
}

module.exports = {
  KPI,
  MONTHLY_MS,
  MONTHS,
  CATEGORIES,
  DEPARTMENTS,
  ALERT_ITEMS,
  INV_DATA,
  VALID_USERS,
  getSimulatedAnswer,
};

