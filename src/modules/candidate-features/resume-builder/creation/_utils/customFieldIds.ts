/**
 * Every field of a custom section needs an id: the editor changes and unchecks a field by it. A resume created from
 * data without field ids gets them here, made from the field's name so that the downloads name it the same way
 * (content_visibility.py): "name:<field name>", then "name:<field name>#2" for the next field of that name.
 */
type Section = { fields?: unknown };
type Field = { id?: unknown; fieldName?: unknown; field_name?: unknown };

export function withCustomFieldIds<T extends Section>(sections: readonly T[] | null | undefined): T[] {
  return (sections ?? []).map((section) => {
    const fields = section?.fields;
    if (!Array.isArray(fields) || (fields as Field[]).every((field) => field?.id)) return section;
    const seen = new Map<string, number>();
    return {
      ...section,
      fields: (fields as Field[]).map((field) => {
        // As the server reads the name: either spelling, an empty one counting as none
        const name = String(field?.fieldName || field?.field_name || "");
        const count = (seen.get(name) ?? 0) + 1;
        seen.set(name, count);
        return field?.id ? field : { ...field, id: count > 1 ? `name:${name}#${count}` : `name:${name}` };
      }),
    };
  });
}
