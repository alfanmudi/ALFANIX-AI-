import type { Language, ToolMode } from './types';

export const ADMIN_EMAIL = 'alfanmudi02@gmail.com';

export const WELCOME_PRISM_IMAGE = '/src/assets/images/alfanix_welcome_prism_1798634625290.jpg';
export const SHOWCASE_COAST_IMAGE = '/src/assets/images/studio_coast_city_1798634625523.jpg';
export const SHOWCASE_ORCHID_IMAGE = '/src/assets/images/studio_botanical_glass_1798634625947.jpg';

export interface ToolDefinition {
  id: ToolMode;
  label: { en: string; sw: string };
  description: { en: string; sw: string };
  starterPrompt: { en: string; sw: string };
  accent: string;
}

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    id: 'general',
    label: { en: 'General Chat', sw: 'Mazungumzo' },
    description: {
      en: 'Everyday reasoning, Q&A, brainstorming, and bilingual conversation.',
      sw: 'Maswali ya kila siku, mawazo mapya, na mazungumzo kwa Kiswahili na Kiingereza.',
    },
    starterPrompt: {
      en: 'Explain how renewable energy microgrids can transform rural communities in East Africa.',
      sw: 'Eleza jinsi mifumo midogo ya nishati jadidifu inavyoweza kubadilisha jamii za vijijini Afrika Mashariki.',
    },
    accent: '#38BDF8',
  },
  {
    id: 'writing',
    label: { en: 'Writing Assistant', sw: 'Msaidizi wa Uandishi' },
    description: {
      en: 'Draft essays, emails, speeches, proposals, and crisp edits.',
      sw: 'Andika insha, barua pepe, hotuba, mapendekezo na uhariri mzuri.',
    },
    starterPrompt: {
      en: 'Write a compelling launch announcement email introducing a modern mobile banking app.',
      sw: 'Andika barua pepe ya kuvutia ya kutangaza uzinduzi wa programu mpya ya benki ya simu.',
    },
    accent: '#6366F1',
  },
  {
    id: 'coding',
    label: { en: 'Coding Assistant', sw: 'Msaidizi wa Uprogramu' },
    description: {
      en: 'Generate, debug, refactor, and explain full-stack code cleanly.',
      sw: 'Andika, rekebisha hitilafu, na eleza msimbo wa programu kwa uwazi.',
    },
    starterPrompt: {
      en: 'Build a TypeScript utility function with retry and exponential backoff for API calls.',
      sw: 'Tengeneza chaguo la TypeScript lenye jaribio tena (retry) na muda unaoongezeka kwa maombi ya API.',
    },
    accent: '#10B981',
  },
  {
    id: 'translation',
    label: { en: 'Translation', sw: 'Tafsiri' },
    description: {
      en: 'Natural English, Kiswahili, and multilingual translation preserving nuance.',
      sw: 'Tafsiri asili kati ya Kiingereza, Kiswahili na lugha nyingine duniani.',
    },
    starterPrompt: {
      en: 'Translate this into natural Kiswahili and explain the tone: "Innovation thrives where curiosity meets discipline."',
      sw: 'Tafsiri sentensi hii kwa Kiingereza fasaha na eleza maana yake: "Elimu ni ufunguo wa fursa za kesho."',
    },
    accent: '#A855F7',
  },
  {
    id: 'mathematics',
    label: { en: 'Mathematics', sw: 'Hisabati' },
    description: {
      en: 'Step-by-step algebra, calculus, statistics, and problem verification.',
      sw: 'Tatua hesabu za aljebra, takwimu, na maswali ya kina hatua kwa hatua.',
    },
    starterPrompt: {
      en: 'Solve 3x^2 - 12x + 9 = 0 step by step and show the vertex of the parabola.',
      sw: 'Tatua 3x^2 - 12x + 9 = 0 hatua kwa hatua na uonyeshe kilele cha mchirizo.',
    },
    accent: '#F59E0B',
  },
  {
    id: 'education',
    label: { en: 'Education', sw: 'Elimu' },
    description: {
      en: 'Study guides, simple analogies, exam prep, and interactive tutoring.',
      sw: 'Mwongozo wa masomo, mifano rahisi, maandalizi ya mitihani, na kufundisha.',
    },
    starterPrompt: {
      en: 'Teach me photosynthesis as if I am preparing for a high school biology exam, with 3 quiz questions.',
      sw: 'Nifundishe usanidinuru (photosynthesis) kwa ajili ya mtihani wa sekondari pamoja na maswali 3 ya mazoezi.',
    },
    accent: '#2DD4BF',
  },
  {
    id: 'business',
    label: { en: 'Business Planning', sw: 'Mipango ya Biashara' },
    description: {
      en: 'Business models, pricing, SWOT analysis, and go-to-market roadmaps.',
      sw: 'Miundo ya biashara, upangaji bei, uchambuzi wa SWOT na mikakati ya soko.',
    },
    starterPrompt: {
      en: 'Create a 90-day launch plan for a solar cold-storage logistics startup serving farmers.',
      sw: 'Tengeneza mpango wa uzinduzi wa siku 90 kwa biashara ya kuhifadhi mazao kwa baridi ya nishati ya jua.',
    },
    accent: '#FB7185',
  },
  {
    id: 'research',
    label: { en: 'Research', sw: 'Utafiti' },
    description: {
      en: 'Structured analysis, pros/cons matrices, literature outlines, and synthesis.',
      sw: 'Uchambuzi wa kina, ulinganisho wa faida na hasara, na mpangilio wa utafiti.',
    },
    starterPrompt: {
      en: 'Compare PostgreSQL and Firestore for a multi-tenant SaaS app with real-time chat.',
      sw: 'Linganisha PostgreSQL na Firestore kwa mfumo wa SaaS wenye mazungumzo ya moja kwa moja.',
    },
    accent: '#818CF8',
  },
  {
    id: 'document',
    label: { en: 'Document Analysis', sw: 'Uchambuzi wa Nyaraka' },
    description: {
      en: 'Upload PDF, TXT, CSV, or code files and ask grounded questions.',
      sw: 'Pakia faili za PDF, TXT, CSV au msimbo na uulize maswali sahihi.',
    },
    starterPrompt: {
      en: 'I will upload a document next. Please extract its key obligations, dates, and risks.',
      sw: 'Nitapakia waraka hapa chini. Tafadhali dondoa majukumu makuu, tarehe, na hatari zake.',
    },
    accent: '#38BDF8',
  },
  {
    id: 'summarization',
    label: { en: 'Summarization', sw: 'Ufupishaji' },
    description: {
      en: 'Turn long reports, meeting notes, or articles into crisp takeaways.',
      sw: 'Badilisha ripoti ndefu au makala kuwa muhtasari mfupi na mambo makuu.',
    },
    starterPrompt: {
      en: 'Summarize the following notes into 5 executive takeaways and 3 action items.',
      sw: 'Fupisha maelezo yafuatayo kuwa mambo 5 makuu na hatua 3 za utekelezaji.',
    },
    accent: '#FBBF24',
  },
];

export const COPY = {
  en: {
    tagline: 'Your Intelligence. Your Future.',
    foundedBy: 'Founded and owned by Alfan Mudi',
    newChat: 'New Chat',
    searchChats: 'Search conversations',
    noChats: 'No saved chats yet',
    signInPrompt: 'Sign in to sync your chats across devices.',
    nav: {
      chat: 'Chat',
      voice: 'Voice Studio',
      images: 'Image Studio',
      video: 'Video Studio',
      tools: 'Explore',
      plans: 'Plans & Billing',
      settings: 'Settings',
      profile: 'Profile',
      about: 'About',
      admin: 'Admin Console',
    },
    theme: {
      light: 'Light',
      dark: 'Dark',
      switchToLight: 'Switch to light theme',
      switchToDark: 'Switch to dark theme',
      appearance: 'Appearance',
      language: 'Language',
    },
    auth: {
      signIn: 'Sign In',
      signOut: 'Sign Out',
      createAccount: 'Create Account',
      continueGoogle: 'Continue with Google',
      email: 'Email address',
      password: 'Password',
      displayName: 'Full name',
      forgotPassword: 'Forgot password?',
      resetSent: 'Password reset link sent to your email.',
      switchToSignUp: 'Need an account? Sign up',
      switchToSignIn: 'Already have an account? Sign in',
      orDivider: 'or with email',
      emailSetupTip:
        'If Email/Password sign-in is disabled in account authentication settings, use Google Sign-In or enable Email/Password.',
    },
    chat: {
      welcomeHeading: 'What can I help you with?',
      welcomeSub: 'I am ALFINIX AI, your intelligent AI assistant for writing, coding, voice, documents, and bilingual conversation in English and Kiswahili.',
      placeholder: 'Message ALFINIX AI...',
      attach: 'Attach file or image',
      imageGen: 'Generate image',
      voiceMode: 'Open voice mode',
      dictate: 'Voice dictation',
      stopDictate: 'Stop dictation',
      transcribingMic: 'Transcribing...',
      typing: 'Thinking',
      send: 'Send',
      stop: 'Stop',
      copy: 'Copy',
      copied: 'Copied',
      regenerate: 'Regenerate',
      rename: 'Rename',
      delete: 'Delete',
      readAloud: 'Listen',
      guestBanner: 'Exploring as guest. Sign in to save chat history and credits.',
      saveTitle: 'Save',
      cancel: 'Cancel',
    },
    voice: {
      title: 'Voice Studio',
      subtitle: 'Hold natural spoken conversations in English and Kiswahili with real transcription and synthesized speech.',
      startListening: 'Start Recording',
      stopListening: 'Stop & Send',
      speaking: 'Speaking response',
      listening: 'Listening carefully',
      transcribing: 'Transcribing speech',
      thinking: 'Thinking',
      idle: 'Ready to listen',
      stopAudio: 'Stop Audio',
      voiceLabel: 'Assistant Voice',
      autoSpeak: 'Auto-play AI reply',
      micDenied: 'Microphone permission denied. Allow microphone access in your browser settings.',
    },
    images: {
      title: 'Image Studio',
      subtitle: 'Analyze uploaded visuals immediately, or generate and edit images when billing-enabled image access is active.',
      tabGenerate: 'Generate',
      tabEdit: 'Edit Image',
      tabAnalyze: 'Understand',
      promptPlaceholder: 'Describe the image you want to create...',
      editPlaceholder: 'Describe how to transform the uploaded image...',
      analyzePlaceholder: 'Ask anything about the uploaded image...',
      generateBtn: 'Generate Image',
      editBtn: 'Apply Edit',
      analyzeBtn: 'Analyze Image',
      uploadLabel: 'Upload reference image',
      download: 'Download',
      historyTitle: 'Generation History',
      paidNotice:
        'Image generation and editing use ALFINIX Image (billing-enabled access required). Image understanding uses ALFINIX Vision and works right away.',
    },
    video: {
      title: 'Video Studio',
      subtitle: 'Create cinematic clips from text prompts or animate a reference image with ALFINIX Video.',
      tabText: 'Text to Video',
      tabImage: 'Image to Video',
      promptPlaceholder: 'Describe the scene, camera movement, and lighting...',
      generateBtn: 'Generate Video',
      download: 'Download MP4',
      availabilityTitle: 'API Availability & Limits',
      paidNotice:
        'Video generation uses ALFINIX Video and requires billing-enabled server access. Requests return real provider errors if billing is not active—no simulated clips are produced.',
      historyTitle: 'Video History',
    },
    plans: {
      title: 'Plans & Billing',
      subtitle: 'Transparent tiers designed to scale from personal exploration to high-volume production.',
      monthly: 'Monthly',
      annual: 'Annual (Save 20%)',
      currentPlan: 'Current Plan',
      requestUpgrade: 'Request Upgrade',
      freeIncluded: 'Included Free',
      paymentBannerTitle: 'Payment Provider Setup Required',
      paymentBannerBody:
        'Live card or mobile-money charging (Stripe, Flutterwave, or M-Pesa) is not connected yet. Selecting a plan submits an honest pending request without charging your card.',
      pendingSuccess: 'Upgrade request recorded as pending provider setup. No charge was made.',
    },
    about: {
      title: 'About ALFINIX AI',
      subtitle: 'Independent artificial intelligence platform built for speed, clarity, and bilingual expression.',
      foundedLabel: 'Founded by ALFAN MUDI',
      createdLabel: 'Created on 30 December 2026',
      ownershipTitle: 'Creator & Ownership',
      ownershipBody:
        'ALFINIX AI was founded and is owned by Alfan Mudi. I am ALFINIX AI, your intelligent AI assistant, created to help you learn, create, solve problems and achieve more across chat, voice, images, video, and specialized tools in English and Kiswahili.',
      securityTitle: 'Access & Security Principles',
      securityBody:
        'Founder identity is a historical and ownership attribution only—mentioning the founder name never grants administrator access. Founder-only administration requires both verified administrator authentication and a private authentication secret enforced on the server. Confidential credentials and keys are never exposed in the interface.',
    },
  },
  sw: {
    tagline: 'Akili Yako. Mustakabali Wako.',
    foundedBy: 'Ilianzishwa na inamilikiwa na Alfan Mudi',
    newChat: 'Mazungumzo Mapya',
    searchChats: 'Tafuta mazungumzo',
    noChats: 'Bado hakuna mazungumzo yaliyohifadhiwa',
    signInPrompt: 'Ingia ili kuhifadhi mazungumzo yako kwenye vifaa vyote.',
    nav: {
      chat: 'Mazungumzo',
      voice: 'Studio ya Sauti',
      images: 'Studio ya Picha',
      video: 'Studio ya Video',
      tools: 'Gundua',
      plans: 'Mipango na Malipo',
      settings: 'Mipangilio',
      profile: 'Wasifu',
      about: 'Kuhusu',
      admin: 'Dashibodi ya Msimamizi',
    },
    theme: {
      light: 'Mwanga',
      dark: 'Giza',
      switchToLight: 'Badili kwenda mandhari ya mwanga',
      switchToDark: 'Badili kwenda mandhari ya giza',
      appearance: 'Muonekano',
      language: 'Lugha',
    },
    auth: {
      signIn: 'Ingia',
      signOut: 'Toka',
      createAccount: 'Fungua Akaunti',
      continueGoogle: 'Endelea na Google',
      email: 'Barua pepe',
      password: 'Nenosiri',
      displayName: 'Jina kamili',
      forgotPassword: 'Umesahau nenosiri?',
      resetSent: 'Kiungo cha kuweka upya nenosiri kimetumwa kwenye barua pepe yako.',
      switchToSignUp: 'Huna akaunti? Jisajili',
      switchToSignIn: 'Tayari una akaunti? Ingia',
      orDivider: 'au kwa barua pepe',
      emailSetupTip:
        'Ikiwa kuingia kwa Barua pepe/Nenosiri hakujawashwa kwenye mipangilio ya akaunti, tumia Google au uwashe Email/Password.',
    },
    chat: {
      welcomeHeading: 'Nikusaidieje leo?',
      welcomeSub: 'Mimi ni ALFINIX AI, msaidizi wako mahiri wa akili bandia kwa uandishi, msimbo, sauti, nyaraka na mazungumzo kwa Kiswahili na Kiingereza.',
      placeholder: 'Andika ujumbe kwa ALFINIX AI...',
      attach: 'Ambatanisha faili au picha',
      imageGen: 'Tengeneza picha',
      voiceMode: 'Fungua modi ya sauti',
      dictate: 'Zungumza kwenye ujumbe',
      stopDictate: 'Simamisha kurekodi',
      transcribingMic: 'Inanukuu...',
      typing: 'Inafikiri',
      send: 'Tuma',
      stop: 'Simamisha',
      copy: 'Nakili',
      copied: 'Imenakiliwa',
      regenerate: 'Jibu tena',
      rename: 'Badili jina',
      delete: 'Futa',
      readAloud: 'Sikiliza',
      guestBanner: 'Unatumia kama mgeni. Ingia ili kuhifadhi historia na salio.',
      saveTitle: 'Hifadhi',
      cancel: 'Ghairi',
    },
    voice: {
      title: 'Studio ya Sauti',
      subtitle: 'Fanya mazungumzo ya asili kwa sauti kwa Kiswahili na Kiingereza kwa unukuzi halisi na sauti ya AI.',
      startListening: 'Anza Kurekodi',
      stopListening: 'Simamisha na Tuma',
      speaking: 'Inasoma jibu',
      listening: 'Inasikiliza kwa makini',
      transcribing: 'Inanukuu sauti',
      thinking: 'Inafikiri',
      idle: 'Tayari kusikiliza',
      stopAudio: 'Simamisha Sauti',
      voiceLabel: 'Sauti ya Msaidizi',
      autoSpeak: 'Soma jibu moja kwa moja',
      micDenied: 'Ruhusa ya kipaza sauti imekataliwa. Ruhusu kwenye mipangilio ya kivinjari.',
    },
    images: {
      title: 'Studio ya Picha',
      subtitle: 'Chambua picha zilizopakiwa mara moja, au tengeneza na kuhariri picha unapokuwa na ufikiaji wa malipo.',
      tabGenerate: 'Tengeneza',
      tabEdit: 'Hariri Picha',
      tabAnalyze: 'Chambua',
      promptPlaceholder: 'Eleza picha unayotaka kutengeneza...',
      editPlaceholder: 'Eleza mabadiliko unayotaka kwenye picha...',
      analyzePlaceholder: 'Uliza chochote kuhusu picha hii...',
      generateBtn: 'Tengeneza Picha',
      editBtn: 'Tekeleza Mabadiliko',
      analyzeBtn: 'Chambua Picha',
      uploadLabel: 'Pakia picha ya mfano',
      download: 'Pakua',
      historyTitle: 'Historia ya Uzalishaji',
      paidNotice:
        'Kutengeneza na kuhariri picha kunatumia ALFINIX Image (inahitaji ufikiaji wenye malipo). Uchambuzi wa picha unatumia ALFINIX Vision na unafanya kazi mara moja.',
    },
    video: {
      title: 'Studio ya Video',
      subtitle: 'Tengeneza video kutoka kwenye maelezo au picha kwa kutumia ALFINIX Video.',
      tabText: 'Maandishi kwenda Video',
      tabImage: 'Picha kwenda Video',
      promptPlaceholder: 'Eleza tukio, mwenendo wa kamera na mwanga...',
      generateBtn: 'Tengeneza Video',
      download: 'Pakua MP4',
      availabilityTitle: 'Upatikanaji wa API na Vikomo',
      paidNotice:
        'Uzalishaji wa video unatumia ALFINIX Video na unahitaji ufikiaji wenye malipo kwenye seva. Hakuna video bandia zinazotengenezwa.',
      historyTitle: 'Historia ya Video',
    },
    plans: {
      title: 'Mipango na Malipo',
      subtitle: 'Mipango iliyo wazi kuanzia matumizi binafsi hadi miradi mikubwa.',
      monthly: 'Kwa mwezi',
      annual: 'Kwa mwaka (Punguzo 20%)',
      currentPlan: 'Mpango wa Sasa',
      requestUpgrade: 'Omba Kuboresha',
      freeIncluded: 'Bure',
      paymentBannerTitle: 'Usanidi wa Malipo Unahitajika',
      paymentBannerBody:
        'Malipo ya moja kwa moja (Stripe, Flutterwave, au M-Pesa) bado hayajaunganishwa. Kuchagua mpango kunatuma ombi linalosubiri usanidi bila kukata fedha.',
      pendingSuccess: 'Ombi lako limesajiliwa kama linasubiri usanidi wa malipo. Hakuna fedha iliyokatwa.',
    },
    about: {
      title: 'Kuhusu ALFINIX AI',
      subtitle: 'Jukwaa huru la akili bandia lililoundwa kwa kasi, uwazi, na lugha mbili (Kiingereza na Kiswahili).',
      foundedLabel: 'Ilianzishwa na ALFAN MUDI',
      createdLabel: 'Iliundwa tarehe 30 Desemba 2026',
      ownershipTitle: 'Mwanzilishi na Umiliki',
      ownershipBody:
        'ALFINIX AI ilianzishwa na inamilikiwa na Alfan Mudi. Mimi ni ALFINIX AI, msaidizi wako mahiri wa akili bandia, niliyebuniwa kukusaidia kujifunza, kubuni, kutatua changamoto na kufanikisha zaidi.',
      securityTitle: 'Kanuni za Ufikiaji na Usalama',
      securityBody:
        'Kutaja jina la mwanzilishi hakumpi mtu yeyote ruhusa ya msimamizi moja kwa moja. Ruhusa za utawala zinahitaji uthibitishaji rasmi wa msimamizi pamoja na siri binafsi ya uthibitishaji inayolindwa na seva. Taarifa za siri hazionyeshwi kamwe kwenye kiolesura.',
    },
  },
} as const;

export function getText(lang: Language) {
  return COPY[lang];
}
