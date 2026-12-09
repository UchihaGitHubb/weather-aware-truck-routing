/** Where the legend and the forecast controls go: the bottom of the map, above its credits. */
export const mapPanelStyle = {
  position: 'absolute',
  zIndex: 1, // Above the markers.
  left: 10,
  bottom: { xs: 38, lg: 10 },
  maxWidth: 'calc(100% - 20px)',
  px: 1.5,
  py: 0.75,
  border: 1,
  borderColor: 'divider',
} as const
