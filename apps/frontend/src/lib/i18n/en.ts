export const en = {
  // Navigation
  'nav.companies': 'Companies',
  'nav.keywords': 'Keywords',

  // Common
  'common.create': 'Create',
  'common.edit': 'Edit',
  'common.delete': 'Delete',
  'common.cancel': 'Cancel',
  'common.save': 'Save',
  'common.confirm': 'Confirm',
  'common.loading': 'Loading…',
  'common.noData': 'No data available.',
  'common.error': 'An error occurred.',
  'common.required': 'This field is required.',
  'common.invalidUrl': 'Invalid URL.',

  // Companies
  'companies.title': 'Companies',
  'companies.createTitle': 'Create Company',
  'companies.editTitle': 'Edit Company',
  'companies.deleteTitle': 'Delete Company',
  'companies.deleteConfirm': 'Are you sure you want to delete this company?',
  'companies.name': 'Name',
  'companies.urls': 'URLs',
  'companies.addUrl': 'Add URL',
  'companies.actions': 'Actions',

  // Keywords
  'keywords.title': 'Keywords',
  'keywords.createTitle': 'Create Keyword',
  'keywords.editTitle': 'Edit Keyword',
  'keywords.deleteTitle': 'Delete Keyword',
  'keywords.deleteConfirm': 'Are you sure you want to delete this keyword?',
  'keywords.query': 'Query',
  'keywords.location': 'Location',
  'keywords.company': 'Company',
  'keywords.actions': 'Actions',
  'keywords.selectLocation': 'Select location…',
  'keywords.selectCompany': 'Select company…',
  'keywords.searchLocation': 'Search locations…',
  'keywords.createLocation': 'Create new location…',

  // Locations
  'locations.createTitle': 'Create Location',
  'locations.name': 'Name',
  'locations.latitude': 'Latitude',
  'locations.longitude': 'Longitude',
  'locations.clickMap': 'Click on the map to select coordinates',
} as const;

export type LocaleKeys = keyof typeof en;
