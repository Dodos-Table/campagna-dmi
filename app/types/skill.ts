// Tipi del catalogo skill (`app/data/skills.json`).
// Il tipo non è inferito dal JSON: le voci hanno forme eterogenee (campi opzionali,
// `page` a volte stringa, chiavi di `variants` diverse) e l'unione risultante
// renderebbe impossibile leggere `skill.variants[grado]`.

/**
 * Scheda della skill al singolo grado. `effect` c'è sempre; gli altri campi
 * sono override: se assenti vale il campo omonimo di primo livello della skill.
 */
export interface SkillVariant {
    effect: string;
    mp?: number;
    mpCondition?: string;
    element?: string;
    target?: string;
    range?: string;
    duration?: string;
    damageBase?: number;
    modifier?: number;
}

export interface Skill {
    key: string;
    name: string;
    section: string;
    category: string;
    /** Assente su alcune voci del catalogo. */
    categoryTags?: string;
    grades: string[];
    /** Di norma un numero, ma alcune voci riportano un intervallo ("1–2") o nulla. */
    page?: number | string;
    source: string;
    role: string;
    action: string;
    roll: string;
    mp: number;
    /** Costo descritto a parole, quando non è un numero fisso di MP. */
    mpCondition?: string;
    element: string;
    save: string;
    target: string;
    range: string;
    duration?: string;
    damageBase: number;
    modifier: number;
    summary: string;
    requirements: string;
    notes: string;
    /** Regole valide per tutti i gradi. */
    generalRules?: string;
    /** Chiavi osservate: Lesser, Great, Greater, Perfect, Unico, o l'elemento per Magic Affinity. */
    variants: Record<string, SkillVariant>;
    effect?: string;
    repeatable?: boolean;
    maxAcquisitions?: number;
}
