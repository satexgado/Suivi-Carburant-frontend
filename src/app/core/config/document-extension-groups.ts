import { CheckboxGroupSection } from '../../design-system/ui/ds-checkbox-group/ds-checkbox-group.component';

/** Known file extensions offered on the "Extensions autorisées" field (document-type-form), grouped by type. */
export const DOCUMENT_EXTENSION_GROUPS: CheckboxGroupSection[] = [
  {
    label: 'Documents',
    options: ['pdf', 'doc', 'docx', 'odt', 'rtf', 'txt', 'csv', 'xls', 'xlsx', 'ods', 'ppt', 'pptx'].map((ext) => ({
      value: ext,
      label: '.' + ext,
    })),
  },
  {
    label: 'Images',
    options: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'heic'].map((ext) => ({
      value: ext,
      label: '.' + ext,
    })),
  },
];
