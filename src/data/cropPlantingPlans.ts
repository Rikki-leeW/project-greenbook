import { sowingRows, seedStarting } from './sowingWindows'
import { harvestEstimateEntries } from './harvestEstimates'
import { canonicalCropKey, cropKey, sameCrop } from './cropIdentity'

export const cropNameKey = cropKey

type Option = readonly [crop: string, reason: string]
type CropPlan = {
  alongside: readonly Option[]
  after: readonly Option[]
  competition: string
  care: string
  soil: string
  established?: boolean
}

const greens: readonly Option[] = [
  ['Leaf lettuce', 'Fills a bright edge and can be harvested before a larger neighbour crowds it.'],
  ['Radish', 'Use a short outer row where roots can be lifted without disturbing the main crop.'],
  ['Baby spinach', 'Pick young leaves while the edge still gets enough light.'],
]
const floweringEdge: readonly Option[] = [
  ['Sweet alyssum', 'Use a low flowering edge with enough light for blooms and access for beneficial insects.'],
  ['Calendula', 'Put a few plants on the edge or in a pot and keep the crop row accessible.'],
  ['Dill', 'Let a plant flower in a separate patch where it has room to grow tall.'],
]
const afterCool: readonly Option[] = [
  ['Bush beans', 'Direct sow once the soil is warm and the local window has opened.'],
  ['Beetroot', 'Use a clear row with enough time for the roots to size up.'],
  ['Leaf lettuce', 'Choose a short crop if temperatures suit and there is only a brief gap.'],
]
const afterWarm: readonly Option[] = [
  ['Garden peas', 'Use an open cool-season window and leave room to install a trellis.'],
  ['Spinach', 'Wait for cooler conditions and pick a window that leaves time for leafy growth.'],
  ['Carrot', 'Sow into a clear, loose row in a suitable window.'],
]
const afterLegumes: readonly Option[] = [
  ['Leaf lettuce', 'Use a short leafy crop if the local window is open.'],
  ['Beetroot', 'Make a fresh seed row and leave room for roots to swell.'],
  ['Radish', 'Use a quick sowing where the next crop is still some weeks away.'],
]
const dryHerbs: readonly Option[] = [
  ['Thyme', 'Use a sunny, free-draining edge with room for the mature plants.'],
  ['Oregano', 'Give it a separate pot if its spread could overtake the bed.'],
  ['Sage', 'Space the mature plants so there is airflow between them.'],
]

const byName = new Map<string, CropPlan>()
function define(names: string, plan: CropPlan) {
  for (const name of names.split('|')) byName.set(cropNameKey(name), plan)
}

define('Tomato|Cherry tomato|Capsicum|Chilli|Eggplant|Tomatillo|Cape gooseberry', {
  alongside: [['Basil', 'Use a sunny edge with regular water and room outside the crop canopy.'], ...greens, floweringEdge[0]],
  after: afterWarm,
  competition: 'Keep the harvest path and the sunny side of the crop clear. Move small neighbours before the canopy closes.',
  care: 'Support tall stems where needed. Check lower leaves for spreading spots after wet weather and water the soil directly.',
  soil: 'Check for other nightshades in the bed history before planting another susceptible crop there.',
})
define('Potato', {
  alongside: [['Bush beans', 'Use a separate row and leave access for hilling and lifting.'], floweringEdge[0], ['Leaf lettuce', 'Use a pot or separate bed edge outside the area you will dig.']],
  after: afterWarm,
  competition: 'Keep spreading vines out of the digging strip and reserve room to mound soil around the stems.',
  care: 'Check for exposed tubers and inspect older leaves for enlarging spots.',
  soil: 'Collect missed tubers and watch for volunteers after lifting. Use a different crop family for the next crop.',
})
define('Cucumber|Bitter melon|Luffa|Gourd|Squash|Winter squash|Pumpkin|Zucchini|Watermelon|Rockmelon', {
  alongside: [floweringEdge[0], floweringEdge[1], ['Radish', 'Use a separate short row and lift before the vines reach it.'], ['Bush beans', 'Give them a separate row clear of runners and room to pick.']],
  after: afterWarm,
  competition: 'Direct runners away from short neighbours and keep room to pick fruit. Trellis only varieties suited to support.',
  care: 'Check older leaves for spreading powdery patches and look for pollinator visits when flowers open.',
  soil: 'Check the history for other cucurbits if disease affected this patch. Cover exposed soil after clearing the vines.',
})
define('Peas|Snow pea|Snow peas|Garden peas|Sugar snap peas|Sugar snap pea|Snap peas|Broad beans|Bush beans|Green beans|Climbing beans|Cowpea|Lima beans|Fenugreek|Field peas|Crimson clover|Vetch|LabLab', {
  alongside: [...greens, floweringEdge[0]],
  after: afterLegumes,
  competition: 'Keep the bright bed edge available for short crops. Leave access to pick pods or cut a cover crop.',
  care: 'After wet weather, check crowded stems and lower leaves for spreading spots or mildew.',
  soil: 'Legumes can fix nitrogen with compatible root bacteria. The next crop’s benefit depends on what was harvested and what healthy plant material decomposes.',
})
define('Broccoli|Brussels sprouts|Cabbage|Chinese cabbage|Cauliflower|Collard greens|Kale|Kohlrabi|Bok choy|Tatsoi|Mizuna|Mustard|Mustard greens|Rocket|Turnip|Turnip greens|Swede|Radish|Daikon|Watermelon radish|Ornamental kale|Garden cress|Wallflower|Stock|Candytuft', {
  alongside: [floweringEdge[0], greens[0], greens[2], ['Spring onions', 'Place in a separate edge row well away from the mature crop canopy.']],
  after: [['Bush beans', 'Use a different family once the warm sowing window opens.'], ['Beetroot', 'Use the cleared row and leave room for the roots.'], ['Leaf lettuce', 'Use a short, unrelated crop when its sowing window fits.']],
  competition: 'Leave space around mature leaves and keep access for watering, harvest and any insect netting.',
  care: 'Check for eggs, caterpillars and chewing before covering. Keep flowering companions outside any insect net.',
  soil: 'Include radish, rocket and other brassicas when checking rotation. If roots were swollen or distorted, identify the cause before repeating a brassica.',
})
define('Carrot|Baby carrot|Parsnip|Salsify|Burdock|Beetroot|Silverbeet|Mangel Wurzel|Celeriac|Jerusalem Artichoke|Sweet potato', {
  alongside: [greens[0], floweringEdge[0], ['Spring onions', 'Use an edge row so both crops can be harvested independently.']],
  after: [['Bush beans', 'Direct sow when the local window and soil temperature suit.'], ['Leaf lettuce', 'Use a short leafy crop after the row has been cleared.'], ['Garden peas', 'Use the cooler window if there is room for support.']],
  competition: 'Keep an access strip for harvest and avoid putting a sprawling neighbour across the row you need to lift.',
  care: 'Look for standing water after irrigation. Check uneven growth against soil compaction and crowding in the row.',
  soil: 'After harvest, cover bare soil and check drainage and soil structure before choosing the next crop.',
})
define('Garlic|Leek|Onion|Shallot|Chives|Garlic chives', {
  alongside: [greens[0], ['Carrot', 'Keep separate rows and water according to each crop’s stage.'], floweringEdge[0]],
  after: [['Bush beans', 'Sow into a cleared row once the warm window opens.'], ['Spinach', 'Use a cool-season window for an unrelated leafy crop.'], ['Beetroot', 'Sow into the open row at the appropriate spacing.']],
  competition: 'Keep the row weed-free and away from the shade of a vigorous neighbour.',
  care: 'Allow airflow and check leaves for spreading damage. Note whether decline matches normal bulb maturity.',
  soil: 'Keep onion, garlic, leek and shallot in the same rotation group when reviewing this bed.',
})
define('Lettuce|Head lettuce|Leaf lettuce|Spinach|Endive|Chicory|Corn Salad|Mesclun|Florence Fennel|Garland|Celery|Sorrel|Warrigal Greens|Leaf amaranth|Chinsaga|Molokhia|Purslane|Dandelion|Stinging Nettle', {
  alongside: [['Radish', 'Use a short row with enough room to lift the roots individually.'], ['Spring onions', 'Use a bright outer row so longer-lived leaves stay accessible.'], floweringEdge[0]],
  after: afterCool,
  competition: 'Reserve access to pick leaves and move neighbouring pots if the area becomes too shaded.',
  care: 'Check the base for slug damage or rotting leaves and note whether heat is triggering early flowering.',
  soil: 'Clear diseased foliage and keep the surface protected between plantings. Use small sowings if you want a steady harvest.',
})
define('Sweet corn|Sweetcorn|Okra|Rosella', {
  alongside: [['Bush beans', 'Use a sunny outer row and keep it clear of the tallest stems.'], greens[0], floweringEdge[0]],
  after: afterWarm,
  competition: 'Watch where the tall crop casts shade. Keep access to both sides of the row for picking.',
  care: 'Check new growth after hot or windy weather and look for repeated damage before choosing a treatment.',
  soil: 'After clearing mature stems, protect the open surface and choose the next crop by window and bed history.',
})
define('Basil|Parsley|Coriander|Dill|Chervil|Anise|Fennel|Cumin|Caraway|Perilla|Green shiso|Angelica', {
  alongside: [['Leaf lettuce', 'Use a separate row with similar watering needs and harvest access.'], floweringEdge[0], ['Calendula', 'Use a separate pot if the flowering plants would crowd the herb.']],
  after: afterCool,
  competition: 'Allow for the taller flowering stems before placing small neighbours. Use a separate pot for vigorous plants.',
  care: 'Check the growing tips and undersides of leaves, and give crowded stems more airflow.',
  soil: 'Where an annual herb is removed, clear the row and check for self-sown seedlings before starting the next crop.',
})
define('Rosemary|Thyme|Sage|Oregano|Greek oregano|Marjoram|Sweet marjoram|Savory|Summer savoury|Lavender|Hyssop|Wormwood|Rue|Tarragon|Russian tarragon|Caper Bush', {
  alongside: dryHerbs,
  after: [['Calendula', 'Use a separate pot or a cleared sunny edge while an established herb stays in place.'], ['Leaf lettuce', 'Try in a separately watered row if the herb is replaced and conditions suit.'], ['Bush beans', 'Use a vacated sunny patch only when the local sowing window is open.']],
  competition: 'Keep mature woody herbs away from small seedlings and give plants with different water needs separate containers.',
  care: 'Check drainage and stem bases first if growth declines, especially after wet weather.',
  soil: 'Keep the root crown clear and check drainage before replacing a plant in the same spot.',
  established: true,
})
define('Mint|Peppermint|Lemon balm|Catnip|Bergamot|Comfrey|Liquorice Root|Lovage|Marshmallow|Meadowsweet|Valerian|Pennyroyal|Tansy|Soapwort|Black cohosh|Burnet|Plantago Plantain', {
  alongside: [floweringEdge[0], ['Parsley', 'Use a separately watered pot or distinct section so you can manage growth independently.'], ['Chives', 'Use a separate clump where it stays visible and easy to harvest.']],
  after: afterCool,
  competition: 'Keep spreading plants contained and leave enough room around established clumps to weed and harvest.',
  care: 'Check leaf damage and moisture in the root zone before altering feeding or watering.',
  soil: 'If removing an established clump, check for regrowth before filling the space with seedlings.',
  established: true,
})
define('Apple|Dwarf apple|Pear|Peach|Plum|Sour cherry|Mango|Grafted mango|Tamarillo|Papaya|Grape|Passionfruit|Raspberry|Blackberry|Blueberry|Wild blueberry|Strawberry|Day-neutral strawberry|Everbearing strawberry|Alpine strawberry|Pineapple|Asparagus|Asparagus Crowns|Asparagus Seed|Globe artichoke|Rhubarb', {
  alongside: [floweringEdge[0], floweringEdge[1], ['Chives', 'Try a separate pot at an accessible sunny edge, outside the main root zone.']],
  after: [['Leaf lettuce', 'Use an open gap or a separate pot if there is enough light.'], ['Radish', 'Use a free row away from permanent roots and crowns.'], ['Calendula', 'Plant a sunny gap that will remain clear while it flowers.']],
  competition: 'Keep access for harvest and pruning. Place new neighbours beyond the crown or in separate pots to protect established roots.',
  care: 'Check flowers, fruit and new leaves separately. Record when damage appears and whether it spreads after rain.',
  soil: 'Use the next-crop list for a nearby gap or after removal. Avoid digging around permanent crowns or roots.',
  established: true,
})
define('Buckwheat|Forage oats|Phacelia', {
  alongside: [['Sweet alyssum', 'Use an accessible edge if you have room for a flowering strip.'], ['Bush beans', 'Keep in a separate strip so you can end cover growth on schedule.'], ['Calendula', 'Use a separate edge or pot if it should keep flowering after the cover is cut.']],
  after: afterWarm,
  competition: 'Reserve a clear boundary and keep the cover from shading the crop row or going to seed where it is unwanted.',
  care: 'Check stand density and plan when to cut the cover before planting again.',
  soil: 'Allow time for residue to settle before sowing into the covered patch. Match the next crop to the local window.',
})
const flowerPlan: CropPlan = {
  alongside: [floweringEdge[0], floweringEdge[1], ['Chives', 'Use a separate pot at the edge so the flower bed stays accessible.']],
  after: [['Calendula', 'Use a sunny gap after annual flowers finish if the local sowing window is open.'], ['Leaf lettuce', 'Use a separate edible planting space with enough light.'], ['Sweet alyssum', 'Plant an open edge where low flowers will stay visible.']],
  competition: 'Compare mature height on the label so shorter neighbours still receive light.',
  care: 'Check leaves, stems and flower buds for damage before deciding whether to intervene.',
  soil: 'Reuse an open gap after annuals finish and leave established roots undisturbed.',
  established: true,
}
define('Borage|Chamomile|Calendula|Echinacea|Evening Primrose|Nasturtium|Alyssum|Poached Egg Plant|Yarrow', flowerPlan)
define('Sunflower|Hollyhock|Foxglove|Bells of Ireland|Larkspur|Cosmos|American Basket Flower|Echinops', {
  ...flowerPlan,
  alongside: [floweringEdge[0], ['Calendula', 'Choose the bright side of the tall planting, with space to pick flowers.'], ['Bush beans', 'Use a separate sunny strip outside the tall crop’s mature shade.']],
  competition: 'Place short neighbours on the bright side and keep the base accessible for staking or cutting.',
  care: 'Check stems for leaning after wind and make sure any ties stay loose as stems thicken.',
})
define('Viola|Pansy|Baby Blue Eyes|Aquilegia|Impatiens|Polka Dot Plant|Tiger Monkey Flower|Forget me not', {
  ...flowerPlan,
  alongside: [['Viola', 'Use an evenly watered edge where the plants have protection from harsh sun.'], ['Impatiens', 'Try in a separate pot in a warm sheltered spot if its light and water needs fit.'], ['Parsley', 'Keep in a nearby pot where it gets sufficient light and remains accessible.']],
  after: [['Viola', 'Fill a cool-season gap with a new planting if it suits your climate.'], ['Parsley', 'Use a separate well-lit pot if the bed stays shaded.'], ['Leaf lettuce', 'Try a bright sheltered gap only if it gets enough light.']],
  competition: 'Keep tall sun-loving plants out of the immediate planting so low flowers stay visible and receive enough light.',
  care: 'Check whether leaves wilt after afternoon sun or stay wet for long periods after watering.',
})
define("Californian Poppy|Billy Buttons|Paper Daisy|Everlasting Daisy|Sturt's Desert Pea|Livingstone daisy|Blue Flax", {
  ...flowerPlan,
  alongside: [['Paper daisy', 'Use a sunny edge with drainage and leave room around the mature plants.'], ['Billy buttons', 'Try in a separate patch with suitable drainage and space to cut stems.'], ['Thyme', 'Use a pot or a separate dry edge if its watering needs fit.']],
  after: [['Calendula', 'Try a sunny opening once the bed is clear and the sowing window is open.'], ['Sweet alyssum', 'Use an accessible flowering edge with suitable moisture.'], ['Thyme', 'Use a free-draining sunny gap where a permanent low herb can stay.']],
  competition: 'Avoid shade from vigorous neighbouring plants and keep the watering zones separate if they dry at different rates.',
  care: 'If seedlings decline, check whether water pools around the stems before increasing irrigation.',
})

const aliases = new Map<string, string>()
for (const [name, , alternate = []] of harvestEstimateEntries) {
  for (const alias of alternate) {
    const key = cropNameKey(alias)
    if (key !== cropNameKey(name) && !aliases.has(key)) aliases.set(key, name)
  }
}
const renamed: Record<string, string> = {
  amaranth: 'Leaf amaranth', artichoke: 'Globe artichoke', potatoes: 'Potato',
  cress: 'Garden cress', collards: 'Collard greens', jalapeño: 'Chilli', 'long red slim cayenne': 'Chilli',
  'head lettuce': 'Lettuce', 'leaf lettuce': 'Lettuce', 'baby spinach': 'Spinach', 'spring onions': 'Onion',
  'sweet alyssum': 'Alyssum',
}
const flowers = new Set(sowingRows.filter(row => row[1] === 'Flowers').map(row => cropNameKey(row[0])))
for (const name of ['Impatiens', 'Ornamental amaranth', 'Carnation', 'Cosmos', 'Dahlia', 'Forget me not', 'Four o clocks', 'Foxglove',
  'Godetia', 'Gypsophila', 'Hollyhock', 'Honesty', 'Larkspur', 'Linaria', 'Livingstone daisy']) flowers.add(cropNameKey(name))

// These notes supplement the planting layout shared by similar crops.
const cropNotes: Record<string, Partial<Pick<CropPlan, 'competition' | 'care' | 'soil'>>> = {
  carrot: { competition: 'Thin the row early. Keep separate access for lifting carrots so nearby shallow roots stay undisturbed.' },
  parsnip: { competition: 'Leave a marked row for the slow-germinating parsnips. Harvest fast edge crops before they close over it.' },
  beetroot: { competition: 'Thin crowded seedlings and leave space for the roots to swell before filling the edge.' },
  'sweet potato': { competition: 'Guide vines away from short plants and keep access to lift the storage roots.' },
  'jerusalem artichoke': { competition: 'Put tall stems where their shade falls away from shorter crops and check for regrowth from missed tubers.' },
  garlic: { soil: 'After lifting and clearing garlic, check the bed for the next planting window and avoid repeating another allium if disease was present.' },
  leek: { competition: 'Leave access for harvesting individual leeks without disturbing the neighbouring row.' },
  broccoli: { competition: 'Leave room to cut the central head and reach side shoots later if the variety produces them.' },
  cauliflower: { care: 'Look between the leaves for chewing and check the developing curd after prolonged wet weather.' },
  cabbage: { care: 'Inspect between the outer leaves as the head tightens, looking for chewing and droppings.' },
  kale: { competition: 'Leave a picking path along the row so you can harvest lower leaves without treading around neighbouring plants.' },
  'brussels sprouts': { competition: 'Keep the tall stems accessible so you can check and pick sprouts from the bottom up.' },
  lettuce: { care: 'Watch for early flowering in hot weather. Check sheltered lower leaves for slug damage.' },
  spinach: { care: 'Check whether warm conditions are pushing plants to flower, and harvest leaves while the plant is still productive.' },
  silverbeet: { competition: 'Leave space around each clump for repeated outer-leaf harvests.' },
  strawberry: { competition: 'Keep runners out of the picking path and give berries room to dry after rain.' },
  blueberry: { soil: 'Keep blueberry roots in suitably acidic soil or potting mix. Place companion plants beside the pot if they need different soil.' },
  mint: { competition: 'Use its own pot to contain the spreading stems and roots.' },
  basil: { care: 'Check the new tips and remove flower shoots if you want to keep picking leaves.' },
  rosemary: { care: 'If the tips decline after wet weather, check whether the root zone stays wet before adding more water.' },
  cucumber: { competition: 'Give vining cucumbers a support and keep a clear picking side. Use a separate strip for short companions.' },
  pumpkin: { competition: 'Reserve a clear route for long runners and keep the fruit and stems clear of the picking path.' },
  zucchini: { competition: 'Leave access around the central crown so large leaves do not hide fruit or shade small neighbours.' },
  'sweet corn': { competition: 'Keep the corn grouped in a block for pollination and use short neighbours along the brighter outer edge.' },
}

export function plantingPlanFor(name: string) {
  const key = cropNameKey(name)
  const alias = renamed[key] ?? aliases.get(key)
  const cultivar = harvestEstimateEntries.find(([label]) => cropNameKey(label) === key)
  const base = alias ? cropNameKey(alias) : [...byName.keys()].sort((a, b) => b.length - a.length)
    .find(known => key.endsWith(` ${known}`) && cultivar)
  const parent = canonicalCropKey(name)
  const plan = byName.get(key) ?? (parent && byName.get(parent)) ?? (base && byName.get(base)) ?? (flowers.has(key) ? flowerPlan : undefined)
  if (!plan) return undefined
  const spacing = seedStarting[key]?.[1] || (base ? seedStarting[base]?.[1] : undefined)
  const otherCrop = ([crop]: Option) => {
    const optionKey = cropNameKey(crop)
    const optionBase = cropNameKey(renamed[optionKey] ?? optionKey)
    return !sameCrop(crop, name) && optionKey !== key && optionKey !== base && optionBase !== key && optionBase !== base
  }
  return { ...plan, ...cropNotes[base || key], ...cropNotes[key], spacing, alongside: plan.alongside.filter(otherCrop), after: plan.after.filter(otherCrop) }
}
