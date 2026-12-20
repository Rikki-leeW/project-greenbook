// Identifiers and source links for browsing. This catalogue does not supply
// sowing windows, growing recommendations, or local availability.
import type { StartMethod } from '../types'

export type PlantReference = {
  name: string
  aliases: string[]
  category: string
  source: string
  start?: StartMethod
  plantingStock?: string
}

const daleys = 'https://www.daleysfruit.com.au'
const daleyBook = 'https://plant.daleysfruit.com.au/Daleys-Fruit-Tree-Catalogue.pdf'
const flemings = 'https://www.flemings.com.au/nurseries/products/fruit-trees.html'
const rhs = 'https://www.rhs.org.uk'
const herb = 'https://www.herbcottage.com.au/collections/culinary-herb-plants'
const seeds = 'https://www.theseedcollection.com.au'
const native = 'https://www.agriculture.gov.au/abares/forestsaustralia/sofr/criterion-2/indicator-2.1d'

function plants(category: string, source: string, names: string, start?: StartMethod): PlantReference[] {
  return names.split('|').map(line => {
    const [name, ...aliases] = line.split(';')
    return { name, aliases, category, source, start }
  })
}

export const plantReferences: readonly PlantReference[] = [
  ...plants('Herbs', herb, 'Bay laurel;Bay leaf;Laurus nobilis|Lemon verbena;Aloysia citrodora|Lemongrass;Lemon grass;Cymbopogon citratus|Vietnamese mint;Rau ram;Vietnamese coriander;Persicaria odorata|Curry leaf tree;Curry leaf;Murraya koenigii;Bergera koenigii|Lemon myrtle;Backhousia citriodora|Stevia;Sweetleaf;Stevia rebaudiana|Sweet cicely;Myrrhis odorata|Burnet;Salad burnet;Sanguisorba minor|Hyssop;Hyssopus officinalis|Anise hyssop;Agastache foeniculum|Woodruff;Sweet woodruff;Galium odoratum', 'bought-plant'),
  ...plants('Herbs', 'https://www.basilealivingherbs.com/asian-herbs-and-greens', 'Culantro;Sawtooth coriander;Mexican coriander;Eryngium foetidum|Garlic chives;Chinese chives;Allium tuberosum|Perilla;Shiso;Perilla frutescens|Gotu kola;Centella asiatica|Pandan;Pandan leaf;Pandanus amaryllifolius', 'bought-plant'),
  ...plants('Herbs', 'https://www.herbcottage.com.au/collections/mint-herb-plants', 'Mint;Mentha|River mint;Australian native mint;Mentha australis|Slender mint;Mentha diemenica|Spearmint;Mentha spicata|Peppermint;Mentha x piperita', 'bought-plant'),
  ...plants('Herbs', rhs + '/herbs/savory/grow-your-own', 'Savory;Savoury|Summer savoury;Summer savory;Satureja hortensis|Winter savoury;Winter savory;Satureja montana', 'bought-plant'),
  ...plants('Herbs', rhs + '/herbs/lovage/grow-your-own', 'Lovage;Levisticum officinale', 'bought-plant'),
  ...plants('Herbs', daleys + '/Asian-Speciality-Fruit-Trees.htm', 'Ceylon cinnamon;True cinnamon;Cinnamomum verum|Black pepper;Peppercorn;Piper nigrum|Nutmeg;Myristica fragrans|Vanilla;Vanilla orchid;Vanilla planifolia', 'bought-plant'),
  ...plants('Herbs', native, 'Anise myrtle;Aniseed myrtle;Syzygium anisatum|Mountain pepper;Tasmanian pepperberry;Tasmannia lanceolata', 'bought-plant'),

  ...plants('Food crops', seeds + '/vegetable/asian-vegtables', 'Choy sum;Yu choy;Chinese flowering cabbage|Chinese broccoli;Gai lan;Kai lan|Komatsuna;Japanese mustard spinach|Water spinach;Kangkong;Kangkung;Ong choy;Ipomoea aquatica|Malabar spinach;Basella alba;Ceylon spinach|Edamame;Vegetable soybean|Yard-long bean;Asparagus bean;Snake bean|Winged bean;Psophocarpus tetragonolobus|Winter melon;Wax gourd;Ash gourd|Bottle gourd;Calabash gourd;Lagenaria siceraria|Snake gourd;Trichosanthes cucumerina|Angled luffa;Ridge gourd;Luffa acutangula|Garland;Shungiku;Garland chrysanthemum;Chrysanthemum greens|Miner’s lettuce;Winter purslane;Claytonia perfoliata'),
  ...plants('Food crops', rhs + '/vegetables/salsify/grow-your-own', 'Black salsify;Scorzonera;Spanish salsify'),
  ...plants('Food crops', rhs + '/vegetables', 'Sea kale;Crambe maritima|Cardoon;Cynara cardunculus|Skirret;Sium sisarum|Oca;New Zealand yam;Oxalis tuberosa|Yacon;Smallanthus sonchifolius|Rhubarb;Rheum rhabarbarum|Chicory;Radicchio;Witloof|Florence fennel;Finocchio;Bulb fennel'),
  ...plants('Food crops', seeds + '/vegetable', 'Celtuce;Stem lettuce;Asparagus lettuce|Kiwano;African horned cucumber;Horned melon|Tomato;Solanum lycopersicum|Cucumber;Cucumis sativus|Potato;Solanum tuberosum|Sweet potato;Kumara;Kūmara;Ipomoea batatas|Capsicum;Bell pepper;Sweet pepper|Eggplant;Aubergine;Brinjal|Rocket;Arugula|Pumpkin;Winter pumpkin'),
  ...plants('Food crops', daleys + '/Asian-Speciality-Fruit-Trees.htm', 'Taro;Colocasia esculenta|Cassava;Manioc;Yuca;Manihot esculenta|Water chestnut;Chinese water chestnut;Eleocharis dulcis|Lotus root;Sacred lotus;Nelumbo nucifera', 'bought-plant'),

  ...plants('Fruit and nuts', flemings, 'Apple;Malus domestica|Pear;European pear|Nashi;Asian pear;Pyrus pyrifolia|Peach;Prunus persica|Nectarine;Smooth-skinned peach|Plum;Japanese plum;European plum|Sweet cherry;Prunus avium|Sour cherry;Tart cherry;Prunus cerasus|Apricot;Prunus armeniaca|Quince;Cydonia oblonga|Almond;Prunus dulcis|Hazelnut;Corylus avellana|Walnut;English walnut;Juglans regia|Sweet chestnut;Castanea sativa', 'bought-plant'),
  ...plants('Fruit and nuts', daleys + '/for-sale/fruit-and-nut-trees.html', 'Fig;Common fig;Ficus carica|Mulberry;Morus|Persimmon;Asian persimmon;Diospyros kaki|Loquat;Japanese medlar;Eriobotrya japonica|Pomegranate;Punica granatum|Feijoa;Pineapple guava;Acca sellowiana|Guava;Common guava;Psidium guajava|Strawberry guava;Cherry guava;Psidium cattleyanum|Avocado;Persea americana|Macadamia;Queensland nut|Pecan;Carya illinoinensis|Carob;Ceratonia siliqua|Pistachio;Pistacia vera|Olive;Olea europaea|Coffee;Arabica coffee;Coffea arabica|Banana;Musa|Coconut;Cocos nucifera|Date palm;Phoenix dactylifera|Cacao;Cocoa tree;Theobroma cacao|Jujube;Chinese date;Ziziphus jujuba|Dragon fruit;Dragonfruit;Pitaya;Pitahaya;Selenicereus undatus;Hylocereus undatus', 'bought-plant'),
  ...plants('Fruit and nuts', daleyBook + '#page=10', 'Lemon;Citrus limon|Lime;Citrus lime|Orange;Sweet orange;Citrus sinensis|Mandarin;Tangerine|Grapefruit;Citrus paradisi|Pomelo;Pummelo;Citrus maxima|Kumquat;Cumquat|Calamondin;Calamansi|Citron;Citrus medica|Buddha’s hand;Fingered citron|Makrut lime;Citrus hystrix|Yuzu;Citrus junos|Tangelo;Mandarin grapefruit hybrid|Custard apple;Atemoya|Cherimoya;Annona cherimola|Sugar apple;Sweetsop;Annona squamosa', 'bought-plant'),
  ...plants('Fruit and nuts', rhs + '/fruit/kiwi/grow-your-own', 'Kiwifruit;Kiwi fruit;Chinese gooseberry|Kiwiberry;Hardy kiwi;Actinidia arguta', 'bought-plant'),
  ...plants('Fruit and nuts', rhs + '/fruit', 'Medlar;Mespilus germanica|Blackcurrant;Black currant;Ribes nigrum|Redcurrant;Red currant;Ribes rubrum|Whitecurrant;White currant|Gooseberry;Ribes uva-crispa|Jostaberry|Boysenberry|Loganberry|Tayberry|Elderberry;Sambucus nigra|Haskap;Honeyberry;Lonicera caerulea|Goji;Wolfberry;Lycium barbarum|Cranberry;Vaccinium macrocarpon', 'bought-plant'),
  ...plants('Fruit and nuts', daleys + '/Asian-Speciality-Fruit-Trees.htm', 'Lychee;Litchi;Litchi chinensis|Longan;Dragon eye;Dimocarpus longan|Rambutan;Nephelium lappaceum|Pulasan;Nephelium ramboutan-ake|Mangosteen;Purple mangosteen;Garcinia mangostana|Yellow mangosteen;Garcinia xanthochymus|Durian;Durio zibethinus|Jackfruit;Artocarpus heterophyllus|Chempedak;Cempedak;Artocarpus integer|Breadfruit;Artocarpus altilis|Star fruit;Carambola;Averrhoa carambola|Bilimbi;Averrhoa bilimbi|Wampee;Clausena lansium|Santol;Sandoricum koetjape|Jambolan;Java plum;Jamun;Syzygium cumini|Wax apple;Java apple;Syzygium samarangense|Malay apple;Syzygium malaccense|Rose apple;Syzygium jambos|Noni;Morinda citrifolia', 'bought-plant'),
  ...plants('Fruit and nuts', daleyBook, 'Abiu;Pouteria caimito|Achacha;Achachairu;Garcinia humilis|Black sapote;Chocolate pudding fruit;Diospyros nigra|White sapote;Casimiroa;Casimiroa edulis|Canistel;Eggfruit;Pouteria campechiana|Mamey sapote;Pouteria sapota|Sapodilla;Chikoo;Manilkara zapota|Star apple;Caimito;Chrysophyllum cainito|Jaboticaba;Jabuticaba;Brazilian grape tree|Grumichama;Brazil cherry;Eugenia brasiliensis|Surinam cherry;Pitanga;Eugenia uniflora|Cherry of the Rio Grande;Eugenia involucrata|Soursop;Graviola;Annona muricata|Rollinia;Biriba;Annona mucosa|Miracle fruit;Synsepalum dulcificum|Ambarella;June plum;Spondias dulcis|Tamarind;Tamarindus indica', 'bought-plant'),

  ...plants('Australian native food plants', native, 'Finger lime;Native finger lime;Citrus australasica|Desert lime;Citrus glauca|Kakadu plum;Gubinge;Terminalia ferdinandiana|Davidson’s plum;Davidsonia|Riberry;Small-leaved lilly pilly;Syzygium luehmannii|Lemon aspen;Acronychia acidula|Quandong;Desert quandong;Santalum acuminatum|Muntries;Munthari;Kunzea pomifera', 'bought-plant'),
  ...plants('Australian native food plants', 'https://www.burwood.nsw.gov.au/files/sharedassets/public/v/2/our-environment/sustainable-living/naidoc-week-flyer-native-edible-planting-guide.pdf', 'Midyim berry;Midgen berry;Austromyrtus dulcis', 'bought-plant'),
  ...plants('Australian native food plants', seeds + '/vegetable', 'Warrigal greens;New Zealand spinach;Tetragonia tetragonioides'),

  ...plants('Flowers', rhs + '/plants/for-places/cut-flowers-growing', 'Rose;Garden rose;Rosa|Peony;Paeonia|Delphinium|Sweet William;Dianthus barbatus|Echinacea;Coneflower|Scabious;Pincushion flower;Scabiosa|Snapdragon;Antirrhinum|Lisianthus;Eustoma|Sweet pea;Lathyrus odoratus|Chrysanthemum;Garden mum|Stock;Matthiola incana|Statice;Limonium sinuatum|Aster|Zinnia|Cosmos|Sunflower;Helianthus annuus|Marigold;Tagetes|Dahlia|Foxglove;Digitalis'),
  ...plants('Flowers', rhs + '/plants', 'Hellebore;Lenten rose;Helleborus|Hydrangea|Camellia|Gardenia|Azalea|Rhododendron|Jasmine;Jasminum|Star jasmine;Trachelospermum jasminoides|Osteospermum;African daisy|Gaura;Whirling butterflies;Oenothera lindheimeri|Pelargonium;Zonal geranium|Geranium;Hardy geranium;Cranesbill|Heuchera;Coral bells|Hosta;Plantain lily|Salvia;Ornamental sage|Penstemon|Nepeta;Catmint|Verbascum;Mullein|Verbena|Butterfly bush;Buddleja|Agapanthus;Lily of the Nile|Daylily;Hemerocallis|Wisteria|Clematis|Honeysuckle;Lonicera', 'bought-plant'),
  ...plants('Bulbs, corms, tubers and rhizomes', rhs + '/plants/types/bulbs/growing-guide', 'Tulip;Tulipa|Daffodil;Narcissus|Jonquil;Narcissus jonquilla|Hyacinth;Hyacinthus orientalis|Grape hyacinth;Muscari|Snowdrop;Galanthus|Bluebell;Hyacinthoides|Ornamental allium;Flowering onion|Lily;True lily;Lilium|Fritillary;Fritillaria|Hippeastrum;Amaryllis hybrid', 'bulb').map(item => ({ ...item, plantingStock: 'Bulb' })),
  ...plants('Bulbs, corms, tubers and rhizomes', 'https://www.tesselaar.net.au/garden-advice/bulbs-for-lazy-gardeners', 'Spring starflower;Ipheion;Tristagma uniflorum|Dutch iris;Iris × hollandica|Nerine;Guernsey lily|Belladonna lily;Amaryllis belladonna|Rain lily;Zephyranthes|Lachenalia;Cape cowslip', 'bulb').map(item => ({ ...item, plantingStock: 'Bulb' })),
  ...plants('Bulbs, corms, tubers and rhizomes', rhs + '/plants/types/bulbs/growing-guide', 'Gladiolus;Sword lily|Crocus;Spring crocus|Saffron crocus;Crocus sativus|Crocosmia;Montbretia|Autumn crocus;Colchicum').map(item => ({ ...item, plantingStock: 'Corm' })),
  ...plants('Bulbs, corms, tubers and rhizomes', 'https://www.tesselaar.net.au/garden-advice/bulbs-for-lazy-gardeners', 'Freesia|Ixia;African corn lily|Sparaxis;Harlequin flower|Tritonia|Watsonia;Bugle lily|Babiana;Baboon flower').map(item => ({ ...item, plantingStock: 'Corm' })),
  ...plants('Bulbs, corms, tubers and rhizomes', rhs + '/plants/types/bulbs/growing-guide', 'Dahlia|Ranunculus;Persian buttercup;Ranunculus asiaticus', 'tuber').map(item => ({ ...item, plantingStock: 'Tuberous roots' })),
  ...plants('Bulbs, corms, tubers and rhizomes', rhs + '/plants/types/bulbs/growing-guide', 'Cyclamen|Tuberous begonia;Begonia × tuberhybrida', 'tuber').map(item => ({ ...item, plantingStock: 'Tuber' })),
  ...plants('Bulbs, corms, tubers and rhizomes', rhs + '/plants/types/bulbs/growing-guide', 'Canna;Canna lily|Bearded iris;Garden iris|Calla lily;Zantedeschia', 'rhizome').map(item => ({ ...item, plantingStock: 'Rhizome' })),
  ...plants('Australian native ornamentals', 'https://www.anbg.gov.au/gnp/', 'Banksia|Grevillea;Spider flower|Kangaroo paw;Anigozanthos|Waratah;Telopea|Bottlebrush;Callistemon|Everlasting Daisy;Paper daisy;Everlasting|Native violet;Viola hederacea|Brachyscome;Native daisy|Native wisteria;Hardenbergia|Kangaroo grass;Themeda triandra|Lomandra;Mat rush|Dianella;Flax lily|Waxflower;Chamelaucium|Boronia|Tea tree;Leptospermum|Native rosemary;Westringia|Crowea|Flannel flower;Actinotus helianthi', 'bought-plant'),
  ...plants('Bulbs, corms, tubers and rhizomes', 'https://www.tesselaar.net.au/growing-guides/anemone%20de%20caen%20mixed', 'Anemone coronaria;Poppy anemone;Windflower').map(item => ({ ...item, plantingStock: 'Corm' })),
  ...plants('Tropical ornamentals', 'https://plants.ces.ncsu.edu/plants/epiphyllum-oxypetalum/', 'Night-blooming orchid cactus;Queen of the Night;Epiphyllum oxypetalum;Dutchman’s pipe cactus', 'bought-plant'),
  ...plants('Tropical ornamentals', 'https://www.plantmark.com.au', 'Cordyline;Palm lily;Ti plant|Heliconia;Lobster claw|Canna;Canna lily|Bird of paradise;Strelitzia reginae|Giant bird of paradise;Strelitzia nicolai|Frangipani;Plumeria|Anthurium;Flamingo flower|Bromeliad;Bromeliaceae|Hibiscus;Tropical hibiscus;Hibiscus rosa-sinensis|Croton;Codiaeum variegatum|Caladium;Caladium bicolor|Alocasia;Elephant ear|Monstera;Swiss cheese plant;Monstera deliciosa|Bougainvillea|Mandevilla;Dipladenia', 'bought-plant'),
]
