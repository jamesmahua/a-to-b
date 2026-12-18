import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { saveStoreCategories } from '@repo/firebase'
import { addCategory, removeCategory, renameCategory, type CategoryChange, type Product, type Store } from '@repo/types'
import { AppText, Button, Notice, Sheet, TextField, theme } from '@repo/ui'
import { productSaveError } from './errors'

export interface CategoriesSheetProps {
  visible: boolean
  store: Store
  products: Product[]
  onClose: () => void
}

/**
 * The store's categories (v0.14.0): rename, add, and remove empty ones.
 * Products keep their category id, so a rename changes nothing else.
 * Reordering comes later.
 */
export function CategoriesSheet({ visible, store, products, onClose }: CategoriesSheetProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [newName, setNewName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!visible) return
    setEditingId(null)
    setNewName('')
    setError(null)
  }, [visible])

  const apply = async (change: CategoryChange, after?: () => void) => {
    if (!change.ok) return setError(change.error)
    setBusy(true)
    setError(null)
    try {
      await saveStoreCategories(store.id, change.categories)
      after?.()
    } catch (e) {
      setError(productSaveError(e))
    } finally {
      setBusy(false)
    }
  }

  const ordered = [...store.categories].sort((a, b) => a.sort - b.sort)
  const count = (id: string) => products.filter((p) => p.categoryId === id).length

  return (
    <Sheet visible={visible} onClose={onClose} title="Categories">
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <AppText variant="small">
        Customers see your products in these groups. Renaming keeps every product in its group.
      </AppText>
      {ordered.map((c) =>
        editingId === c.id ? (
          <View key={c.id} style={styles.edit}>
            <TextField label="Category name" value={name} onChangeText={setName} autoFocus />
            <View style={styles.buttons}>
              <Button
                label="Save name"
                fullWidth={false}
                loading={busy}
                onPress={() => apply(renameCategory(store.categories, c.id, name), () => setEditingId(null))}
              />
              <Button label="Cancel" variant="ghost" fullWidth={false} onPress={() => setEditingId(null)} />
            </View>
          </View>
        ) : (
          <View key={c.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <AppText>{c.name}</AppText>
              <AppText variant="small">
                {count(c.id)} {count(c.id) === 1 ? 'product' : 'products'}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setEditingId(c.id)
                setName(c.name)
                setError(null)
              }}
              style={styles.link}
            >
              <AppText variant="label">Rename</AppText>
            </Pressable>
            {count(c.id) === 0 ? (
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => apply(removeCategory(store.categories, c.id, products))}
                style={styles.link}
              >
                <AppText variant="label" tone="danger">
                  Remove
                </AppText>
              </Pressable>
            ) : null}
          </View>
        ),
      )}
      <View style={styles.edit}>
        <TextField label="Add a category" value={newName} onChangeText={setNewName} placeholder="e.g. Hot meals" />
        <Button
          label="Add category"
          variant="secondary"
          loading={busy}
          disabled={!newName.trim()}
          onPress={() => apply(addCategory(store.categories, newName), () => setNewName(''))}
        />
      </View>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space[2],
    paddingVertical: theme.space[2],
    borderTopWidth: 1,
    borderTopColor: theme.color.borderSubtle,
  },
  edit: { gap: theme.space[2], paddingTop: theme.space[2] },
  buttons: { flexDirection: 'row', gap: theme.space[2] },
  link: { minHeight: theme.touch, justifyContent: 'center', paddingHorizontal: theme.space[2] },
})
