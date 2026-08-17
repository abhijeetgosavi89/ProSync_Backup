import mongoose, { Schema, Document } from 'mongoose';

/**
 * 🎨 App Settings Model
 * 
 * Stores global application settings that can be configured by admins:
 * - Background preferences (type, image, intensity)
 * - Theme defaults
 * - Branding settings
 * - Feature flags
 */

export interface IAppSettings extends Document {
    // Appearance settings
    appearance: {
        defaultTheme: 'light' | 'dark' | 'system';
        defaultColorScheme: string;
        defaultBackgroundType: string;
        backgroundImage: string | null;
        backgroundIntensity: 'low' | 'medium' | 'high';
        allowUserCustomization: boolean;
        companyLogo: string | null;
        favicon: string | null;
    };

    // Branding
    branding: {
        companyName: string;
        primaryColor: string;
        accentColor: string;
        tagline: string;
    };

    // Feature flags
    features: {
        enableAIChat: boolean;
        enableNotifications: boolean;
        enableDarkMode: boolean;
        enableCustomBackgrounds: boolean;
        enableGamification: boolean;
        enableLeaderboard: boolean;
    };

    // Theme management
    theme?: string;
    accentColor?: string;
    backgroundType?: string;
    customBackgroundImage?: string | null;
    glassmorphism?: boolean;
    quietHours?: {
        enabled: boolean;
        startHour: number;
        endHour: number;
        bypassCategories: string[];
    };
    customThemes?: any[];
    activeTheme?: any;




    // Metadata
    updatedAt: Date;
    updatedBy: mongoose.Types.ObjectId;
}

interface IAppSettingsModel extends mongoose.Model<IAppSettings> {
    getSettings(): Promise<IAppSettings>;
    updateSettings(updates: Partial<IAppSettings>, userId?: string): Promise<IAppSettings>;
}

const appSettingsSchema = new Schema<IAppSettings>({
    appearance: {
        defaultTheme: {
            type: String,
            enum: ['light', 'dark', 'system'],
            default: 'system'
        },
        defaultColorScheme: {
            type: String,
            default: 'ocean'
        },
        defaultBackgroundType: {
            type: String,
            enum: [
                'gradient', 'particles', 'waves', 'aurora', 'geometric', 'constellation', 'minimal', 'image',
                'vanta-birds', 'vanta-waves', 'vanta-fog', 'vanta-net', 'vanta-globe',
                'vanta-cells', 'vanta-halo', 'vanta-dots'
            ],
            default: 'gradient'
        },
        backgroundImage: {
            type: String,
            default: null
        },
        backgroundIntensity: {
            type: String,
            enum: ['low', 'medium', 'high'],
            default: 'medium'
        },
        // Control mode: how much employees can customize
        // - 'full': Admin controls everything, employees can't change anything
        // - 'colors': Employees can only change colors and light/dark mode
        // - 'all': Employees have full customization (admin settings are just defaults)
        controlMode: {
            type: String,
            enum: ['full', 'colors', 'all'],
            default: 'all'
        },
        // Legacy fields (kept for backwards compatibility)
        allowUserCustomization: {
            type: Boolean,
            default: true
        },
        disableBackgrounds: {
            type: Boolean,
            default: false
        },
        // List of enabled background styles (empty = all enabled)
        enabledBackgroundStyles: {
            type: [String],
            default: ['gradient', 'particles', 'waves', 'aurora', 'geometric', 'constellation', 'minimal',
                'vanta-birds', 'vanta-waves', 'vanta-fog', 'vanta-net', 'vanta-globe', 'vanta-cells', 'vanta-halo', 'vanta-dots']
        },
        companyLogo: {
            type: String,
            default: null
        },
        favicon: {
            type: String,
            default: null
        }
    },
    branding: {
        companyName: {
            type: String,
            default: 'PROSync'
        },
        primaryColor: {
            type: String,
            default: '#3B82F6'
        },
        accentColor: {
            type: String,
            default: '#8B5CF6'
        },
        tagline: {
            type: String,
            default: 'Smart Task Management'
        }
    },
    features: {
        enableAIChat: {
            type: Boolean,
            default: true
        },
        enableNotifications: {
            type: Boolean,
            default: true
        },
        enableDarkMode: {
            type: Boolean,
            default: true
        },
        enableCustomBackgrounds: {
            type: Boolean,
            default: true
        },
        enableGamification: {
            type: Boolean,
            default: true
        },
        enableLeaderboard: {
            type: Boolean,
            default: true
        }
    },
    theme: {
        type: String,
        default: null
    },
    accentColor: {
        type: String,
        default: null
    },
    backgroundType: {
        type: String,
        enum: ['solid', 'gradient', 'image', 'animated'],
        default: null
    },
    customBackgroundImage: {
        type: String,
        default: null
    },
    glassmorphism: {
        type: Boolean,
        default: null
    },
    quietHours: {
        enabled: { type: Boolean, default: false },
        startHour: { type: Number, default: 22 },
        endHour: { type: Number, default: 7 },
        bypassCategories: [{ type: String }]
    },
    customThemes: {
        type: [Schema.Types.Mixed],
        default: []
    },
    activeTheme: {
        type: Schema.Types.Mixed,
        default: null
    },

    updatedAt: {
        type: Date,
        default: Date.now
    },
    updatedBy: {
        type: Schema.Types.ObjectId,
        ref: 'Employee',
        required: false
    }
}, {
    collection: 'appsettings',
    versionKey: false
});

// Update timestamp on save
appSettingsSchema.pre('save', function (next) {
    this.updatedAt = new Date();
    next();
});

// Ensure only one document exists (singleton pattern)
appSettingsSchema.statics.getSettings = async function () {
    let settings = await this.findOne();
    if (!settings) {
        settings = await this.create({});
    }
    return settings;
};

appSettingsSchema.statics.updateSettings = async function (updates: Partial<IAppSettings>, userId?: string) {
    let settings = await this.findOne();
    if (!settings) {
        settings = new this(updates);
    } else {
        Object.assign(settings, updates);
    }
    if (userId) {
        settings.updatedBy = new mongoose.Types.ObjectId(userId);
    }
    await settings.save();
    return settings;
};

export const AppSettings = mongoose.model<IAppSettings, IAppSettingsModel>('AppSettings', appSettingsSchema);
export default AppSettings;

