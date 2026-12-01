export const EXT_PERMS = {
    GENERATION: "generation",
    INTERCEPTOR: "interceptor",
    TOOLS: "tools",
    CORS_PROXY: "cors_proxy",
    CONTEXT_HANDLER: "context_handler",
    GENERATION_PARAMETERS: "generation_parameters",
    EPHEMERAL_STORAGE: "ephemeral_storage",
    CHARACTERS: "characters",
    CHATS: "chats",
    WORLD_BOOKS: "world_books",
    PERSONAS: "personas",
    CHAT_MUTATION: "chat_mutation",
    EVENT_TRACKING: "event_tracking",
    UI_PANELS: "ui_panels",
    APP_MANIPULATION: "app_manipulation",
    OAUTH: "oauth",
    PUSH_NOTIFICATION: "push_notification",
    IMAGE_GEN: "image_gen"
} as const;

export const requiredPerms:string[] = [EXT_PERMS.CHATS, EXT_PERMS.CHAT_MUTATION];