const watering = {
  title: 'When to water',
  answer: 'For most vegetables, check the soil just below the surface. Water slowly at the base when the soil is drying so the roots get a good soak. Recheck pots often in hot or windy weather. In a bed, recent rain and how well your soil holds moisture will change when you need to water again.',
  followUp: 'What are you growing, is it in a pot or a bed, and is the soil still damp below the surface?',
  links: [{ label: 'Watering the vegetable garden · UF/IFAS Extension', url: 'https://gardeningsolutions.ifas.ufl.edu/plants/edibles/vegetables/watering-the-vegetable-garden/' }],
}

const plantHealth = {
  title: 'Checking for pests and disease',
  answer: 'Check both sides of the leaves and look at the newest growth. Clusters of small insects and sticky residue can point to aphids. Ragged holes can have several causes, so look for caterpillars or their droppings. If there are spots, yellowing or wilting, note where it started and check the soil and recent conditions too.',
  followUp: 'What plant is affected, where did the damage start, and what can you see under the leaves?',
  links: [
    { label: 'Aphid identification · UC Integrated Pest Management', url: 'https://ipm.ucanr.edu/home-and-landscape/aphids/' },
    { label: 'Leaf-feeding caterpillars · UC Integrated Pest Management', url: 'https://ipm.ucanr.edu/home-and-landscape/leaf-feeding-caterpillars/' },
    { label: 'Plant problem clues · UC Integrated Pest Management', url: 'https://ipm.ucanr.edu/home-and-landscape/houseplant-problems/' },
  ],
}

export function sprigStarterGuides(question: string, photo: boolean) {
  const guides = []
  if (/\b(?:water(?:ing|ed)?|irrigat\w*|moisture|dry soil)\b/i.test(question)) guides.push(watering)
  if (photo || /\b(?:pests?|diseas\w*|bugs?|insects?|aphids?|caterpillar\w*|looper\w*|holes?|spots?|patches|mildew|mould|mold|blight|rot\w*|wilt\w*|yellow\w*)\b/i.test(question)) guides.push(plantHealth)
  return guides
}
