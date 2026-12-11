import { useMemo } from 'react'
import { View } from 'react-native'
import { theme } from '@repo/ui'
import { qrMatrix, rowRuns } from '../../lib/brand'

/**
 * A scannable QR code drawn with plain Views (no image, no native module), so it
 * looks the same on Android, iOS and the web. Includes the white quiet zone
 * scanners need around the code.
 */
export function QrCode({ value, size = 120, label }: { value: string; size?: number; label?: string }) {
  const matrix = useMemo(() => qrMatrix(value), [value])
  const quiet = 2 // modules of white border on each side
  const cell = size / (matrix.length + quiet * 2)

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label ?? `QR code linking to ${value}`}
      style={{ width: size, height: size, padding: cell * quiet, backgroundColor: '#FFFFFF' }}
    >
      {matrix.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', height: cell }}>
          {rowRuns(row).map(([dark, length], i) => (
            <View
              key={i}
              style={{ width: cell * length, height: cell, backgroundColor: dark ? theme.color.textStrong : '#FFFFFF' }}
            />
          ))}
        </View>
      ))}
    </View>
  )
}
