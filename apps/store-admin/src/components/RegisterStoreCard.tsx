import { View } from 'react-native'
import { useRouter } from 'expo-router'
import { signOut } from '@repo/firebase'
import { AppText, Button, Card, theme } from '@repo/ui'

/**
 * Shown wherever an account has no store yet: the board, Products, Your brand.
 * One clear way forward: register the store (spec §10.3, v0.12.0).
 */
export function RegisterStoreCard({ showLogOut = false }: { showLogOut?: boolean }) {
  const router = useRouter()
  return (
    <Card>
      <AppText variant="heading">Register your store</AppText>
      <AppText>
        Tell us about your store: what you sell, where you are, where you deliver and your opening hours. It takes
        about 5 minutes. We’ll check your details and get you selling on Klick&Kolleka.
      </AppText>
      <View style={{ gap: theme.space[2] }}>
        <Button label="Register your store" onPress={() => router.push('/setup')} />
        {showLogOut ? <Button label="Log out" variant="secondary" onPress={() => signOut()} /> : null}
      </View>
    </Card>
  )
}
