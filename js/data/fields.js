// Definizione centralizzata dei campi del mezzo.
// Usata sia per la scheda informativa sia per il form di modifica.

export const CAMPI_MEZZO = [
  { group: 'Identificazione', fields: [
    { key: 'identificativo', label: 'Identificativo / Targa', type: 'text', required: true },
    { key: 'selettiva_cri', label: 'Selettiva CRI', type: 'text', hint: 'Solo il n° del mezzo: il prefisso del comitato è automatico. Es. 06 → 10-06' },
    { key: 'uso', label: 'Uso / Sigla radio', type: 'text' },
    { key: 'parco', label: 'Parco auto (sede)', type: 'text' },
  ]},
  { group: 'Stato', fields: [
    { key: 'stato', label: 'Stato', type: 'select', options: ['Operativa','In manutenzione','Ferma','Riserva','Dismesso'] },
    { key: 'dettaglio_stato', label: 'Dettaglio stato', type: 'text' },
  ]},
  { group: 'Tipologia e allestimento', fields: [
    { key: 'tipo_mezzo', label: 'Tipo mezzo', type: 'text' },
    { key: 'allestimento', label: 'Allestimento', type: 'text' },
    { key: 'allestitore', label: 'Allestitore', type: 'text' },
  ]},
  { group: 'Veicolo', fields: [
    { key: 'marca', label: 'Marca', type: 'text' },
    { key: 'modello', label: 'Modello', type: 'text' },
    { key: 'cc', label: 'Cilindrata', type: 'text' },
    { key: 'alimentazione', label: 'Alimentazione', type: 'select', options: ['Gasolio','Benzina','Benzina/GPL','Metano','Elettrico','Ibrido'] },
    { key: 'posti', label: 'Posti a sedere', type: 'text' },
    { key: 'patente', label: 'Patente / config.', type: 'text' },
    { key: 'telaio', label: 'N° Telaio', type: 'text' },
  ]},
  { group: 'Immatricolazione', fields: [
    { key: 'anno_prima_immatricolazione', label: 'Anno prima immatricolazione', type: 'text' },
    { key: 'anno_immatricolazione_cri', label: 'Anno immatricolazione CRI', type: 'text' },
  ]},
  { group: 'Revisione', fields: [
    { key: 'ultima_revisione', label: 'Ultima revisione', type: 'date' },
    { key: 'periodo_revisione_anni', label: 'Periodo revisione (anni)', type: 'number' },
    { key: 'scadenza_revisione', label: 'Scadenza revisione', type: 'date' },
  ]},
  { group: 'Pneumatici e catene', fields: [
    { key: 'misura_pneumatici', label: 'Misura pneumatici', type: 'text' },
    { key: 'gruppo_catene', label: 'Gruppo catene', type: 'text' },
  ]},
  { group: 'Carburante e telepass', fields: [
    { key: 'carta_carburante', label: 'N° Carta carburante', type: 'text' },
    { key: 'pin_carta', label: 'PIN carta carburante', type: 'text' },
    { key: 'telepass', label: 'N° Telepass', type: 'text' },
  ]},
  { group: 'Note', fields: [
    { key: 'note', label: 'Note', type: 'textarea', full: true },
  ]},
];

// Elenco piatto delle chiavi
export const CHIAVI_MEZZO = CAMPI_MEZZO.flatMap(g => g.fields.map(f => f.key));

export const TIPI_MANUTENZIONE = [
  'Tagliando','Riparazione','Pneumatici','Revisione','Carrozzeria',
  'Assicurazione','Bollo','Rifornimento','Altro'
];
