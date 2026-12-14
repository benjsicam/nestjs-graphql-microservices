import { useState, type ChangeEvent } from 'react'

type FormValues = Record<string, string>

/** The state of a form's text fields, and the props that bind an input to one of them. */
export const useForm = <TValues extends FormValues>(initialValues: TValues) => {
  const [values, setValues] = useState<TValues>(initialValues)

  const field = <TName extends keyof TValues & string>(name: TName) => ({
    name,
    value: values[name],
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValues((current) => ({ ...current, [name]: event.target.value }))
  })

  return { values, setValues, field, reset: () => setValues(initialValues) }
}
