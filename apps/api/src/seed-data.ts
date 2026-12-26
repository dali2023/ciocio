/** Données reprises du site www.ciaociao.com.tn (décembre 2026). Traductions arabes à relire par CIAO CIAO. */
type P = [slug: string, fr: string, ar: string, featured?: 1];
export const CATEGORIES: { slug: string; fr: string; ar: string; image?: string; parent?: string; demoPrice?: number; products?: P[] }[] = [
  { slug: 'viennoiseries', fr: 'Viennoiseries', ar: 'معجنات', image: 'viennoiseries' },
  { slug: 'croissants', parent: 'viennoiseries', fr: 'Croissants', ar: 'كرواسون', image: 'viennoiseries', demoPrice: 1800, products: [
    ['croissant-nature', 'Croissant nature', 'كرواسون سادة'], ['croissant-aux-amandes', 'Croissant aux amandes', 'كرواسون باللوز', 1], ['pain-au-chocolat', 'Pain au chocolat', 'خبز بالشوكولاتة'],
    ['noisette-chocolat', 'Noisette chocolat', 'بندق وشوكولاتة'], ['double-chocolat', 'Double chocolat', 'شوكولاتة مضاعفة'], ['lunette-au-chocolat', 'Lunette au chocolat', 'لونات بالشوكولاتة'],
    ['pain-creme-chocolat', 'Pain crème chocolat', 'خبز بالكريمة والشوكولاتة'], ['carre-au-chocolat', 'Carré au chocolat', 'مربع بالشوكولاتة'], ['mini-croissant', 'Mini croissant', 'ميني كرواسون']] },
  { slug: 'cakes', parent: 'viennoiseries', fr: 'Cakes', ar: 'كيك', image: 'cakes', demoPrice: 9500, products: [
    ['cake-grand-modele', 'Cake grand modèle', 'كيك حجم كبير'], ['cake-au-chocolat', 'Cake au chocolat', 'كيك بالشوكولاتة'], ['cake-marbre-au-chocolat', 'Cake marbré au chocolat', 'كيك رخامي بالشوكولاتة'],
    ['cake-au-citron', 'Cake au citron', 'كيك بالليمون'], ['cup-cake', 'Cupcake', 'كب كيك'], ['mini-cake', 'Mini cake', 'ميني كيك']] },
  { slug: 'gateaux', fr: 'Gâteaux', ar: 'مرطبات', image: 'morceaux' },
  { slug: 'entremets', parent: 'gateaux', fr: 'Entremets', ar: 'أنترميه', image: 'entremets', demoPrice: 38000, products: [
    ['alalambra', 'Alalambra', 'ألالمبرا', 1], ['pistache', 'Entremets pistache', 'أنترميه بالفستق', 1], ['noisette', 'Entremets noisette', 'أنترميه بالبندق'], ['cheese-cake-oreo', 'Cheesecake Oreo', 'تشيز كيك أوريو', 1], ['cafe', 'Entremets café', 'أنترميه بالقهوة'],
    ['cafe-mozart', 'Café Mozart', 'كافيه موزارت'], ['nougatine', 'Nougatine', 'نوغاتين'], ['coeur-framboise', 'Cœur framboise', 'قلب التوت', 1], ['coeur-chocolat', 'Cœur chocolat', 'قلب الشوكولاتة']] },
  { slug: 'gateaux-en-morceaux', parent: 'gateaux', fr: 'Gâteaux en morceaux', ar: 'قطع مرطبات', image: 'tranches', demoPrice: 5500, products: [
    ['pistache-2', 'Tranche pistache', 'شريحة فستق', 1], ['intense-chocolat', 'Tranche intense chocolat', 'شريحة شوكولاتة مكثفة'], ['opera', 'Tranche opéra', 'شريحة أوبرا'], ['noisette-2', 'Tranche noisette', 'شريحة بندق'], ['desert', 'Tranche désert', 'شريحة ديزير'],
    ['mertello', 'Mertello', 'مرتيلو'], ['cheese-cake-caramel', 'Cheesecake caramel', 'تشيز كيك بالكراميل'], ['cheese-cake-oreo-2', 'Tranche cheesecake Oreo', 'شريحة تشيز كيك أوريو'], ['cheese-cake-citron', 'Cheesecake citron', 'تشيز كيك بالليمون', 1]] },
  { slug: 'gateaux-soirees', parent: 'gateaux', fr: 'Gâteaux soirées', ar: 'مرطبات السهرات', image: 'soirees', demoPrice: 2200, products: [
    ['gateaux-soiree-parfait-chocolat', 'Bouchée parfait chocolat', 'قطعة بارفيه شوكولاتة'], ['gateaux-soiree-opera', 'Bouchée opéra', 'قطعة أوبرا'], ['gateaux-soiree-desert', 'Bouchée désert', 'قطعة ديزير'], ['gateaux-soiree-noisette', 'Bouchée noisette', 'قطعة بندق'], ['gateaux-soiree-pistache', 'Bouchée pistache', 'قطعة فستق']] },
  { slug: 'patisseries-legeres', parent: 'gateaux', fr: 'Pâtisseries légères', ar: 'مرطبات خفيفة', image: 'legeres', demoPrice: 3200, products: [
    ['mille-feuille-fondant', 'Mille-feuille fondant', 'ميل فاي فوندان'], ['mille-feuille-amande', 'Mille-feuille amande', 'ميل فاي باللوز'], ['delice-gateau', 'Délice', 'ديليس'], ['linza', 'Linza', 'لينزا'], ['tarte-libanais-au-sesame', 'Libanais au sésame', 'لبناني بالسمسم'], ['herssa', 'Herssa', 'هريسة حلوة']] },
  { slug: 'gateaux-anniversaire', parent: 'gateaux', fr: 'Gâteaux d’anniversaire', ar: 'مرطبات أعياد الميلاد', image: 'anniversaires', demoPrice: 85000, products: [
    ['jungle', 'Jungle', 'الغابة'], ['les-jumeaux', 'Les jumeaux', 'التوأم'], ['l-ecole', 'L’école', 'المدرسة'], ['bambino', 'Bambino', 'بامبينو']] },
  { slug: 'gateaux-fiancailles', parent: 'gateaux', fr: 'Gâteaux de fiançailles', ar: 'مرطبات الخطوبة', image: 'ceremonies', demoPrice: 180000, products: [['ceremonie', 'Cérémonie', 'الحفل']] },
  { slug: 'biscuits', fr: 'Biscuits', ar: 'بسكويت', image: 'hero-biscuits', demoPrice: 8500, products: [
    ['bachkoutou-vanille', 'Bachkoutou vanille', 'بشكوطو بالفانيليا'], ['bachkoutou-au-graines-de-sesame', 'Bachkoutou aux graines de sésame', 'بشكوطو بالجلجلان'], ['bachkoutou-au-chocolat-et-au-graines-de-sesame', 'Bachkoutou chocolat et sésame', 'بشكوطو بالشوكولاتة والجلجلان'],
    ['biscuit-soleil', 'Biscuit soleil', 'بسكويت الشمس'], ['cookies', 'Cookies', 'كوكيز'], ['palmier', 'Palmier', 'بالمييه'], ['meringue', 'Meringue', 'ميرانغ']] },
  { slug: 'glaces-et-yaourts', fr: 'Glaces et yaourts glacés', ar: 'مثلجات وياغورت مجمد', image: 'glaces', demoPrice: 4500, products: [
    ['ice-cream-pistache', 'Glace pistache', 'مثلجات بالفستق', 1], ['ice-cream-vanille', 'Glace vanille', 'مثلجات بالفانيليا'], ['ice-cream-fraise', 'Glace fraise', 'مثلجات بالفراولة'], ['ice-cream-citron', 'Glace citron', 'مثلجات بالليمون'],
    ['ice-cream-noisette', 'Glace noisette', 'مثلجات بالبندق'], ['ice-cream-ferrero', 'Glace Ferrero', 'مثلجات فيريرو'], ['ice-cream-oreo', 'Glace Oreo', 'مثلجات أوريو'], ['ice-cream-chewing-gum', 'Glace chewing-gum', 'مثلجات بنكهة العلكة']] },
  { slug: 'sales', fr: 'Salés', ar: 'مالح', image: 'sales' },
  { slug: 'pates', parent: 'sales', fr: 'Pâtés et jalousies', ar: 'باتي وجالوزي', image: 'sales', demoPrice: 3000, products: [
    ['pate-au-poulet', 'Pâté au poulet', 'باتي بالدجاج'], ['pate-au-thon', 'Pâté au thon', 'باتي بالتن'], ['pizza-couverte', 'Pizza couverte', 'بيتزا مغطاة'], ['jalousie-speciale', 'Jalousie spéciale', 'جالوزي خاصة'], ['jalousie', 'Jalousie', 'جالوزي']] },
  { slug: 'souffles', parent: 'sales', fr: 'Soufflés', ar: 'سوفلي', image: 'sales', demoPrice: 3500, products: [
    ['soufflee-au-thon', 'Soufflé au thon', 'سوفلي بالتن'], ['soufflee-galette', 'Soufflé galette', 'سوفلي غاليت'], ['soufflee-merguez', 'Soufflé merguez', 'سوفلي بالمرقاز'], ['soufflee-chawarma', 'Soufflé chawarma', 'سوفلي بالشاورما']] },
  { slug: 'sales-soirees', parent: 'sales', fr: 'Salés soirées', ar: 'مالح السهرات', image: 'soirees', demoPrice: 2500, products: [
    ['mini-hamburger', 'Mini hamburger', 'ميني همبرغر'], ['roulee', 'Roulé', 'رولي'], ['mille-feuille-salee', 'Mille-feuille salé', 'ميل فاي مالح'], ['verine-salee', 'Verrine salée', 'فيرين مالحة']] },
];
const daily = (open: string, close: string, sat = close) => [1, 2, 3, 4, 5, 6, 7].map((d) => [d, open, d === 6 ? sat : close] as const);
/** Plans officiels du site d'origine. Les autres boutiques n'y avaient aucun plan valide : l'adresse sert alors de recherche. */
export const MAPS: Record<string, string> = {
  ENS: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3278.558213557378!2d10.750905315720848!3d34.74152868042399!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x1301d32a44aeeeb1%3A0xaf2d8af889b1d259!2sCiao+Ciao+Croissanterie!5e0!3m2!1sfr!2stn!4v1524132655248',
  SKZ: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d9538.42236063739!2d10.764023132437122!3d34.797448138930505!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x1301d2497c8e508f%3A0x80be34aaa9f6d075!2sCiao+Ciao+Croissanterie+Glacerie!5e0!3m2!1sfr!2stn!4v1524132821992',
  GB1: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d6435.838850286214!2d10.101185337603646!3d33.88420283628908!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x12556fb45e6d21e1%3A0x660166bf46225e1d!2sCiao+Ciao!5e0!3m2!1sfr!2stn!4v1543390975482',
  LAF: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3277.4115898249784!2d10.717050914611661!3d34.7704123804166!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x1301d39e1f035329%3A0x996e254411ba54bf!2sCiao+Ciao+l%27afrane!5e0!3m2!1sfr!2stn!4v1560084247211',
};
type Shop = { code: string; slug: string; fr: string; ar: string; address: string; city: string; phone: string; image: string | null; lat?: number; lng?: number; hours: (readonly [number, string, string])[]; demo: { delivery: boolean; table: boolean } };
export const RESTAURANTS: Shop[] = [
  { code: 'BBS', slug: 'beb-bhar-sfax', fr: 'Beb Bhar', ar: 'باب بحر', address: '56, rue Patrice Lumumba', city: 'Sfax', phone: '+216 58 424 351', image: 'boutique-beb-bhar', hours: [1, 2, 3, 4, 5, 6].map((d) => [d, '06:00', '18:00'] as const), demo: { delivery: false, table: false } },
  { code: 'MBS', slug: 'majida-boulila', fr: 'Majida Boulila', ar: 'ماجدة بوليلة', address: 'Av. Majida Boulila, imm. Monia', city: 'Sfax', phone: '+216 58 424 352', image: 'boutique-majida-boulila', hours: daily('00:00', '00:00'), demo: { delivery: true, table: true } },
  { code: 'ENS', slug: 'ennasria', fr: 'Ennasria', ar: 'الناصرية', address: 'Imm. Ennasria, bloc C, magasin n° 5', city: 'Sfax', phone: '+216 58 424 353', image: 'boutique-ennasria', hours: daily('08:00', '22:00', '23:00'), demo: { delivery: true, table: true } },
  { code: 'SKZ', slug: 'sakiet-ezzit', fr: 'Sakiet Ezzit', ar: 'ساقية الزيت', address: 'Route de Tunis km 7', city: 'Sfax', phone: '+216 58 424 354', image: 'boutique-sakiet-ezzit', hours: daily('05:00', '00:00', '01:00'), demo: { delivery: true, table: true } },
  { code: 'LAF', slug: 'lafrane', fr: 'Lafrane', ar: 'الأفران', address: 'Route Lafrane km 5, à côté de la mosquée Assalem', city: 'Sfax', phone: '+216 58 424 343', image: 'boutique-lafrane', hours: daily('05:00', '00:00', '01:00'), demo: { delivery: true, table: true } },
  { code: 'GB1', slug: 'beb-bhar-gabes', fr: 'Gabès Beb Bhar', ar: 'قابس باب بحر', address: '11, avenue Mongi Slim (devant la clinique Bon Secours)', city: 'Gabès', phone: '+216 58 424 368', image: 'boutique-gabes', hours: daily('00:00', '00:00'), demo: { delivery: true, table: false } },
  { code: 'GB2', slug: 'gabes-2', fr: 'Gabès Ibn Khaldoun', ar: 'قابس ابن خلدون', address: 'Av. Ibn Khaldoun', city: 'Gabès', phone: '+216 58 424 305', image: null, hours: daily('00:00', '00:00'), demo: { delivery: false, table: false } },
  { code: 'MAH', slug: 'mahres', fr: 'Mahrès (franchise)', ar: 'المحرس', address: 'Av. Habib Bourguiba', city: 'Mahrès', phone: '+216 92 520 421', image: null, hours: daily('08:00', '22:00', '23:00'), demo: { delivery: false, table: false } },
  // Absente du site d'origine : adresse, téléphone et position relevés dans des annuaires, à confirmer. Horaires inconnus.
  { code: 'AOU', slug: 'aouina-tunis', fr: 'L’Aouina', ar: 'العوينة', address: 'Rue Cheikh Mohamed Enneifer, L’Aouina', city: 'Tunis', phone: '+216 58 424 780', image: null, lat: 36.862488, lng: 10.264703, hours: [], demo: { delivery: true, table: false } },
];
export const DEMO_HOURS = daily('08:00', '22:00');
export const DEMO_SECTORS: Record<string, string[]> = {
  AOU: ['L’Aouina', 'La Soukra', 'Les Berges du Lac'],
  MBS: ['Sfax centre', 'Sfax Médina', 'Route de Tunis'], ENS: ['Sfax centre', 'Ennasria', 'Route de l’Aéroport'], SKZ: ['Sakiet Ezzit', 'Route de Tunis', 'Route de Teniour'], LAF: ['Route Lafrane', 'Route El Ain', 'Route de Teniour'], GB1: ['Gabès centre', 'Gabès Médina', 'Jara'],
};
/** Étapes reprises de l'ancien site. Photos d'époque en 1997 et 2001 ; ensuite, les boutiques telles qu'elles sont aujourd'hui. */
export const HISTORY = [
  { when: '1997', image: '/images/histoire-1997.webp', text: { fr: 'La première croissanterie de Sfax ouvre au cœur du centre-ville, à Beb Bhar, pour offrir un nouveau goût de petit déjeuner. Sur 40 m², le magasin propose viennoiseries et salés.', ar: 'افتتاح أول محل كرواسون في صفاقس بقلب المدينة، في باب بحر، لتقديم مذاق جديد لفطور الصباح.' } },
  { when: '2001', image: '/images/histoire-2001.webp', text: { fr: 'Le deuxième point de vente ouvre à Majida Boulila, avec une diversité de pâtisseries sucrées et salées.', ar: 'افتتاح نقطة البيع الثانية بماجدة بوليلة بتشكيلة من الحلويات والمالح.' } },
  { when: '2008', image: '/images/boutique-ennasria.webp', text: { fr: 'Ennasria accueille le troisième point de vente : glaces, gâteaux, yaourts glacés et biscuits.', ar: 'الناصرية تستقبل نقطة البيع الثالثة: مثلجات ومرطبات وياغورت مجمد وبسكويت.' } },
  { when: '2011', image: '/images/boutique-sakiet-ezzit.webp', text: { fr: 'Tout un univers de pâtisserie s’installe à Sakiet Ezzit.', ar: 'افتتاح محل ساقية الزيت.' } },
  { when: '2014', image: '/images/boutique-majida-boulila.webp', text: { fr: 'Le magasin Majida Boulila est réaménagé, avec un espace client et un nouveau logo.', ar: 'تجديد محل ماجدة بوليلة مع فضاء للحرفاء وشعار جديد.' } },
  { when: '2017', image: null, text: { fr: 'Ciao Ciao fête ses 20 ans et rénove Ennasria et Sakiet Ezzit.', ar: 'تشاو تشاو تحتفل بعشرين سنة.' } },
  { when: '2018', image: '/images/boutique-gabes.webp', text: { fr: 'Après l’aménagement de Beb Bhar, la maison se développe hors de Sfax et ouvre à Gabès.', ar: 'التوسع خارج صفاقس وافتتاح محل قابس.' } },
];
const TODO = '> **À compléter et à valider par CIAO CIAO** avant publication.';
export const PAGES = [
  { slug: 'notre-histoire', image: null, published: true, title: { fr: 'Notre histoire', ar: 'قصتنا' }, excerpt: { fr: 'De la première croissanterie de Sfax à une maison présente à Sfax, Gabès, Mahrès et Tunis.', ar: 'من أول محل كرواسون في صفاقس إلى دار حاضرة في صفاقس وقابس والمحرس وتونس.' }, body: { fr: '' }, blocks: [{ type: 'timeline', steps: HISTORY }] },
  { slug: 'savoir-faire', image: '/images/geste.webp', published: true, title: { fr: 'Savoir-faire et qualité', ar: 'الخبرة والجودة' }, excerpt: { fr: 'Une équipe de pâtissiers chevronnés et des ingrédients rigoureusement choisis.', ar: 'فريق من الحلوانيين المتمرسين ومكونات مختارة بعناية.' }, body: {
    fr: `Depuis 1997, l’équipe de Ciao Ciao prépare viennoiseries, gâteaux, glaces et salés. Nous avons mis au point notre propre recette de croissants aux amandes.\n\n## La sélection de nos ingrédients\nNous sélectionnons rigoureusement nos matières premières : fruits, variétés de chocolat, fruits secs et tous les composants de nos préparations.\n\n## Sécurité et hygiène\nUn matériel performant et une équipe compétente garantissent un produit de qualité et de bonnes conditions de travail. Nous respectons des règles strictes de sécurité et d’hygiène.`,
    ar: `منذ 1997 يحضّر فريق تشاو تشاو المعجنات والمرطبات والمثلجات والمالح، وقد ابتكرنا وصفتنا الخاصة للكرواسون باللوز.\n\n## اختيار المكونات\nنختار بعناية المواد الأولية: الغلال وأنواع الشوكولاتة والفواكه الجافة.\n\n## السلامة والنظافة\nنحترم قواعد صارمة للسلامة والنظافة من أجل منتوج سليم.` } },
  { slug: 'mentions-legales', image: null, published: false, title: { fr: 'Mentions légales', ar: 'الإشعارات القانونية' }, excerpt: null, body: { fr: TODO, ar: TODO } },
  { slug: 'confidentialite', image: null, published: false, title: { fr: 'Politique de confidentialité', ar: 'سياسة الخصوصية' }, excerpt: null, body: { fr: TODO, ar: TODO } },
  { slug: 'conditions-generales', image: null, published: false, title: { fr: 'Conditions générales de vente', ar: 'الشروط العامة للبيع' }, excerpt: null, body: { fr: TODO, ar: TODO } },
];
export const BANNERS = [
  { image: '/images/hero-gateau.webp', link: '/carte', title: { fr: 'Le goût de la différence', ar: 'طعم الاختلاف' }, subtitle: { fr: 'Croissanterie, pâtisserie et glacerie à Sfax depuis 1997. Commandez en ligne, retirez en boutique ou faites-vous livrer.', ar: 'كرواسون ومرطبات ومثلجات في صفاقس منذ 1997. اطلب عبر الإنترنت واستلم من المحل أو حتى باب المنزل.' }, cta: { fr: 'Commander', ar: 'اطلب الآن' } },
  { image: '/images/hero-glaces.webp', link: '/carte/glaces-et-yaourts', title: { fr: 'Du plaisir à croquer', ar: 'متعة في كل قضمة' }, subtitle: { fr: 'Pistache, fraise, noisette : nos glaces, à la coupe ou à emporter.', ar: 'فستق، فراولة، بندق: مثلجاتنا في الكأس أو للحمل.' }, cta: { fr: 'Voir les glaces', ar: 'المثلجات' } },
  { image: '/images/hero-biscuits.webp', link: '/carte/biscuits', title: { fr: 'L’élégance est dans les arômes', ar: 'الأناقة في النكهات' }, subtitle: { fr: 'Bachkoutou, palmiers, cookies et meringues pour accompagner le thé.', ar: 'بشكوطو وبالمييه وكوكيز وميرانغ مع الشاي.' }, cta: { fr: 'Voir les biscuits', ar: 'البسكويت' } },
];
/** Fin d'année : les textes n'annoncent aucune remise. Celle-ci s'affiche seule si le code promo associé est actif. */
export const FESTIVE = {
  until: '2027-01-10T22:59:59Z',
  banners: [
    { sortOrder: -3, couponCode: 'FETES2026', image: '/images/geste.webp', link: '/carte/entremets', publishAt: null, unpublishAt: '2026-12-31T22:59:59Z', title: { fr: 'Les fêtes se terminent en douceur', ar: 'اختموا السنة بحلاوة' }, subtitle: { fr: 'Entremets et gâteaux à partager pour le réveillon, à commander en ligne et à retirer en boutique.', ar: 'مرطبات وكعك للمشاركة ليلة رأس السنة، اطلبوها عبر الإنترنت واستلموها من المحل.' }, cta: { fr: 'Choisir mon dessert', ar: 'اختر التحلية' } },
    { sortOrder: -2, couponCode: null, image: '/images/fetes-buffet.webp', link: '/carte/gateaux-soirees', publishAt: null, unpublishAt: '2026-12-31T22:59:59Z', title: { fr: 'Le buffet du réveillon', ar: 'مائدة رأس السنة' }, subtitle: { fr: 'Mini-gâteaux et verrines pour vos invités du 31 décembre.', ar: 'حلويات صغيرة وكؤوس لضيوفكم ليلة 31 ديسمبر.' }, cta: { fr: 'Composer mon buffet', ar: 'حضّر المائدة' } },
    { sortOrder: -3, couponCode: 'ANNEE2027', image: '/images/fetes-2027.webp', link: '/carte', publishAt: '2026-12-31T23:00:00Z', unpublishAt: '2027-01-10T22:59:59Z', title: { fr: 'Bonne année 2027', ar: 'سنة سعيدة 2027' }, subtitle: { fr: 'Toute la maison vous souhaite une année gourmande.', ar: 'كل فريق الدار يتمنى لكم سنة حلوة.' }, cta: { fr: 'Voir la carte', ar: 'القائمة' } },
  ],
  // Montants d'exemple : codes inactifs hors démonstration, à valider par la direction.
  coupons: [
    { code: 'FETES2026', label: 'Fêtes de fin d’année : 10 %', type: 'PERCENT' as const, value: 10, maxDiscount: 10000, minCart: 20000, startsAt: '2026-12-25T23:00:00Z', endsAt: '2026-12-31T22:59:59Z' },
    { code: 'ANNEE2027', label: 'Nouvelle année : 5 DT', type: 'AMOUNT' as const, value: 5000, maxDiscount: null, minCart: 40000, startsAt: '2026-12-31T23:00:00Z', endsAt: '2027-01-10T22:59:59Z' },
  ],
};
export const REDIRECTS: [string, string][] = [
  ['/fr/accueil', '/fr'], ['/en/home', '/fr'], ['/fr/categories', '/fr/carte'], ['/fr/nos-boutiques', '/fr/restaurants'], ['/fr/Galerie', '/fr/carte'], ['/fr/presentation', '/fr/notre-histoire'], ['/fr/qualite', '/fr/savoir-faire'],
  ['/fr/produits/Viennoiserie', '/fr/carte/viennoiseries'], ['/fr/produits/croissant', '/fr/carte/croissants'], ['/fr/produits/cake', '/fr/carte/cakes'], ['/fr/produits/gateaux', '/fr/carte/gateaux'], ['/fr/produits/gateaux-europeens', '/fr/carte/gateaux'], ['/fr/produits/entremets', '/fr/carte/entremets'],
  ['/fr/produits/gateaux-en-morceaux', '/fr/carte/gateaux-en-morceaux'], ['/fr/produits/gateaux-soirees', '/fr/carte/gateaux-soirees'], ['/fr/produits/patisserie-legere', '/fr/carte/patisseries-legeres'], ['/fr/produits/gateaux-anniversaire', '/fr/carte/gateaux-anniversaire'], ['/fr/produits/gateaux-fiancailles', '/fr/carte/gateaux-fiancailles'],
  ['/fr/produits/biscuit', '/fr/carte/biscuits'], ['/fr/produits/gelaterie-et-yaourterie', '/fr/carte/glaces-et-yaourts'], ['/fr/produits/sale', '/fr/carte/sales'], ['/fr/produits/pate', '/fr/carte/pates'], ['/fr/produits/soufflet', '/fr/carte/souffles'], ['/fr/produits/sale-soiree', '/fr/carte/sales-soirees'], ['/fr/produits/Nosrealisations', '/fr/carte'],
];
export const SITE = { phone: '+216 58 424 366', email: 'marketing@ciaociao.tn', address: '56, avenue Patrice Lumumba, 3000 Sfax', facebook: 'https://www.facebook.com/CiaoCiaoPageofficiel/', instagram: 'https://www.instagram.com/patisserie_ciaociao/', contactRouting: {} };
