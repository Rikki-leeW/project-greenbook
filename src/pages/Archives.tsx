import FunctionPageTemplate from '../components/templates/FunctionPageTemplate'
import type { GardenData, KnowledgeRelationshipTargetType } from '../types'
import type { AppPage } from '../types/navigation'

interface Props {
  garden: GardenData
  onNavigate: (page: AppPage) => void
  onOpen: (type: KnowledgeRelationshipTargetType, id: string) => void
}

export default function Archives({ garden, onNavigate, onOpen }: Props) {
  const groups = [
    { title: 'Plant Stories', type: 'plant-story', records: garden.plantStories.filter(record => record.isArchived).map(record => ({ ...record, name: record.displayName || record.plantName })) },
    { title: 'Growing recipes', type: 'growing-setup', records: (garden.growingSetups ?? []).filter(record => record.isArchived) },
    { title: 'Ingredients', type: 'ingredient', records: (garden.ingredients ?? []).filter(record => record.isArchived) },
    { title: 'Products', type: 'product', records: (garden.products ?? []).filter(record => record.isArchived) },
  ] as const
  const populated = groups.filter(group => group.records.length > 0)

  return (
    <FunctionPageTemplate activePage="archives" onNavigate={onNavigate} pageId="archives-top"
      className="garden-category-page" eyebrow="Garden of Mine" title="Archives"
      intro="Open an archived record to review it or restore it.">
      {populated.length === 0 && <p>Your archive is empty.</p>}
      {populated.map(group => (
        <section key={group.type} className="content-card">
          <h2>{group.title}</h2>
          <ul>
            {group.records.map(record => (
              <li key={record.id}>
                <button type="button" className="secondary-button" onClick={() => onOpen(group.type, record.id)}>
                  {record.name}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </FunctionPageTemplate>
  )
}
