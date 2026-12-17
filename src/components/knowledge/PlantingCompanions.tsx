import { plantingPlanFor } from '../../data/cropPlantingPlans'
import { PlantingHistory, soilCareSource } from './PlantingHistory'
import { useState } from 'react'
import type { KnowledgeRelationship } from '../../types'
import { cropCare, growingFamily, peaCompanions, peaSuccessors, isGardenPea, growingSources, plantingCompanion, type PlantingPlace } from '../../utils/placePlanting'

export interface PlantingTrialDraft {
  title: string
  question: string
  relationships: KnowledgeRelationship[]
}

export default function PlantingCompanions({ plant, plantStoryId, spot, initialTopic, onTrial, onNext }: {
  plant?: string
  plantStoryId?: string
  spot?: PlantingPlace
  initialTopic?: string
  onTrial: (draft: PlantingTrialDraft) => void
  onNext: () => void
}) {
  const [topic, setTopic] = useState(initialTopic === 'pests' || initialTopic === 'soil' ? initialTopic : 'pair')
  const [activeProblem, setActiveProblem] = useState(false)
  const [problem, setProblem] = useState('unknown')
  const recordedCrops = [...new Set(spot?.occupied.map(story => story.plantName) ?? [])]
  const [selectedCrop, setSelectedCrop] = useState('')
  const subject = plant || (recordedCrops.includes(selectedCrop) ? selectedCrop : recordedCrops[0]) || ''
  const idea = plantingCompanion(subject, spot)
  const care = cropCare(subject)
  const plantingPlan = plantingPlanFor(subject)
  const pea = isGardenPea(subject)
  const brassica = growingFamily(subject) === 'brassica'
  const separateRoots = spot?.space === 'compact' || spot?.container && spot.space !== 'roomy'
  const linkedPlantId = spot?.occupied.find(story => story.plantName === subject)?.id ?? plantStoryId
  const caterpillars = problem === 'caterpillars' || (problem === 'unknown' && brassica && !activeProblem)
  return <details id="sprig-companion-care" className="field-crop" open={Boolean(initialTopic)}>
    <summary>{subject ? `Planting advice for ${subject}` : 'Companion planting and crop care'}</summary>
    {!plant && recordedCrops.length > 1 && <div className="field-controls"><label>Which crop?
      <select value={subject} onChange={event => {
        setSelectedCrop(event.target.value)
        setProblem('unknown')
        setActiveProblem(false)
      }}>{recordedCrops.map(crop => <option key={crop}>{crop}</option>)}</select>
    </label></div>}
    {subject && <p>Advice for {subject}{spot ? ` at ${spot.place.name}` : ''}.</p>}
    <div className="field-actions">
      <button type="button" className="field-button" aria-pressed={topic === 'pair'} onClick={() => setTopic('pair')}>What grows well alongside it?</button>
      <button type="button" className="field-button" aria-pressed={topic === 'compete'} onClick={() => setTopic('compete')}>What competes with it?</button>
      <button type="button" className="field-button" aria-pressed={topic === 'pests'} onClick={() => setTopic('pests')}>Pests and diseases</button>
      <button type="button" className="field-button" aria-pressed={topic === 'soil'} onClick={() => setTopic('soil')}>Soil care and rotation</button>
      {spot && <button type="button" className="field-button" onClick={onNext}>What should I plant here next?</button>}
    </div>
    {topic === 'pair' && <>
      {(!plantingPlan || !idea.title.startsWith('No verified')) && <>
        <h4>{idea.title}</h4><p>{idea.text}</p>{!pea && <p>{idea.extra}</p>}
      </>}
      {(plantingPlan || pea) && <>
        {spot?.container && spot.space !== 'roomy' && <p>For this container, use nearby pots for companions unless there is room for all plants at mature size.</p>}
        <h4>Grow alongside {subject}</h4>
        <ul>{(pea
          ? [...peaCompanions.map(({ crop, placement }) => [crop, placement] as const),
             ['Sweet alyssum', 'Use a sunny edge or nearby pot to provide flowers for beneficial insects.'] as const]
          : plantingPlan?.alongside)?.map(([crop, reason]) => <li key={crop}><strong>{crop}.</strong> {reason}</li>)}</ul>
        <h4>{plantingPlan?.established ? 'Plant in a nearby gap or after removal' : `Plant after ${subject}`}</h4>
        <ul>{(pea
          ? peaSuccessors.map(({ crops, timing }) => [crops, timing] as const)
          : plantingPlan?.after)?.map(([crop, reason]) => <li key={crop}><strong>{crop}.</strong> {reason}</li>)}</ul>
        {pea && <p>{idea.extra}</p>}
        <p>Check each crop’s local sowing window and mature spacing before planting.</p>
        <p><a href="https://extension.umd.edu/resource/vegetable-succession-and-companion-planting"
          target="_blank" rel="noreferrer">Companion and succession planting guidance</a></p>
      </>}
      {idea.evidence === 'Context-dependent' && <button type="button" className="field-button" onClick={() => onTrial({
        title: idea.title,
        question: `Does ${idea.title.toLowerCase()} make a measurable difference to growth or pest damage under otherwise similar conditions?`,
        relationships: [
          ...(spot ? [{ targetType: 'growing-place' as const, targetId: spot.place.id }] : []),
          ...(linkedPlantId ? [{ targetType: 'plant-story' as const, targetId: linkedPlantId }] : []),
        ],
      })}>Draft a Garden Trial</button>}
    </>}
    {topic === 'compete' && <><p>{care?.competition ?? plantingPlan?.competition ?? (separateRoots
      ? 'In a small container, use a separate pot for the companion. Roots draw from the same limited water and nutrients, and crowded leaves dry more slowly.'
      : 'Check mature width, root room and how the taller crop casts shade. Separate heavy feeders or plants with different watering needs into their own pots or rows. Leave enough space for air to move between the mature plants.')}</p>{plantingPlan?.spacing && <p>Seed chart spacing for {subject}: {plantingPlan.spacing} cm. Check your variety’s packet.</p>}</>}
    {topic === 'soil' && <>
      {spot && <PlantingHistory spot={spot} crop={subject} />}
      {(!spot || !care?.soil) && <p>{care?.soil ?? plantingPlan?.soil ?? 'Cover bare soil between crops and check drainage before planting.'}</p>}
    </>}
    {topic === 'pests' && <>
      <div className="field-controls"><label>What are you concerned about?
        <select value={problem} onChange={event => setProblem(event.target.value)}>
          <option value="unknown">I’m not sure</option><option value="caterpillars">Cabbage caterpillars</option>
          <option value="slugs">Slugs or snails</option><option value="leaf-spots">Leaf spots or mildew</option>
        </select>
      </label></div>
      <label className="field-check"><input type="checkbox" checked={activeProblem} onChange={event => setActiveProblem(event.target.checked)} /> Damage is already present</label>
      {problem === 'unknown' && (care || plantingPlan) && !activeProblem ? <p>{care?.prevention ?? plantingPlan?.care}</p> : problem === 'unknown' && care?.inspect ? <p>{care.inspect}</p> : problem === 'slugs' ? <p>{activeProblem ? 'Check after dusk or on a damp morning for slugs and fresh slime trails. Look beneath pots and boards and remove slugs you find.' :
        'Remove damp hiding places near seedlings and water early so the surface dries before night. Plant neighbours for growing fit.'}</p> :
        activeProblem ? <p>{caterpillars ? 'Check leaf undersides and the centre of the crop for eggs, caterpillars and droppings. Remove visible caterpillars before covering the crop.' :
          problem === 'leaf-spots' ? 'Check which leaves are affected, how fast spots are spreading, and how long the foliage stays wet. Several problems look similar. Improve airflow and water at soil level while you seek an identification.' :
            'Look at the new damage and the undersides of leaves first. Identify what is causing it before choosing a treatment. For persistent poor growth, a soil test may help you decide whether nutrients or pH are involved.'}</p> :
          <p>{caterpillars ? 'For cabbage caterpillar prevention, fine insect mesh with sealed edges is a more direct option. Check for eggs or larvae before covering. Uncover crops that need insect pollination when they flower.' :
            'Give plants space for airflow, water at the base and rotate susceptible crops where a soil-borne disease is a concern. Use a barrier only for the pest it excludes.'}</p>}

    </>}
    <p><a href={topic === 'pests' ? (problem === 'slugs' ? 'https://extension.umn.edu/garden-and-home/yard-and-garden/yard-and-garden-insects/slugs' :
      problem === 'unknown' && care ? care.source : !activeProblem && caterpillars ? growingSources.prevention : growingSources.pest) :
      topic === 'soil' ? soilCareSource : topic === 'compete' ? care?.source ?? growingSources.spacing : isGardenPea(subject) ? growingSources.peas : growingSources.companion} target="_blank" rel="noreferrer">Growing guidance and evidence</a></p>
  </details>
}
