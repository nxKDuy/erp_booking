const STORAGE_KEY = 'ui_preferences_v1';

const DEFAULT_FEATURES_ADMIN = {
    dashboard: true,
    bookings: true,
    bookingHistory: true,
    resources: true,
    combos: true,
    decorators: true,
    logs: true,
    resourceTypes: true,
};

const DEFAULT_FEATURES_USER = {
    dashboard: true,
    bookings: true,
    bookingHistory: true,
    resources: false,
    combos: false,
    decorators: false,
    logs: false,
    resourceTypes: false,
};

const ADMIN_ONLY_FEATURES = ['resources', 'combos', 'decorators', 'logs', 'resourceTypes'];

const DEFAULT_UI = {
    animations: true,
    glassEffect: true,
    compactMode: false,
    accentColor: '#667eea',
};

const safeParse = (v) => {
    try {
        return JSON.parse(v);
    } catch (_) {
        return null;
    }
};

export const getUiPreferences = (user) => {
    const all = safeParse(localStorage.getItem(STORAGE_KEY)) || {};
    const key = user?.username || 'guest';
    const roleDefaults = user?.roles?.includes('ROLE_ADMIN') ? DEFAULT_FEATURES_ADMIN : DEFAULT_FEATURES_USER;

    const existing = all[key] || {};
    return {
        ui: { ...DEFAULT_UI, ...(existing.ui || {}) },
        features: { ...roleDefaults, ...(existing.features || {}) },
    };
};

export const saveUiPreferences = (user, prefs) => {
    const all = safeParse(localStorage.getItem(STORAGE_KEY)) || {};
    const key = user?.username || 'guest';
    const isAdmin = user?.roles?.includes('ROLE_ADMIN');
    const normalized = {
        ui: { ...DEFAULT_UI, ...(prefs?.ui || {}) },
        features: {
            ...(isAdmin ? DEFAULT_FEATURES_ADMIN : DEFAULT_FEATURES_USER),
            ...(prefs?.features || {}),
        },
    };

    if (!isAdmin) {
        ADMIN_ONLY_FEATURES.forEach((f) => {
            normalized.features[f] = false;
        });
    }

    all[key] = normalized;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
};

export const canAccessFeature = (prefs, featureKey) => {
    if (!prefs || !prefs.features) return false;
    return !!prefs.features[featureKey];
};
