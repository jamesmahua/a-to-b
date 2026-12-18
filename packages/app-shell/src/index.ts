/**
 * @repo/app-shell — the parts every K&K app shares: root layout, login,
 * sign-up and the role guard. Each app adds its own screens on top.
 */
export { RootLayout } from './RootLayout'
export { LoginScreen } from './LoginScreen'
export { RegisterScreen } from './RegisterScreen'
export { RequireRole, FullScreenSpinner, webUrlForRole } from './RequireRole'
export { safeNextPath, withNext, signedOutRoute, canSelfSignUp, signUpCopy, SIGN_UP_FIRST } from './routes'
export { HomePlaceholder } from './HomePlaceholder'
export { APP_VERSION, versionLabel, readAppVersion, type AppVersion } from './version'
export { ProductsManager, type ProductsManagerProps } from './products/ProductsManager'
