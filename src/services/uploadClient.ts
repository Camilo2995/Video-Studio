interface UploadImageResponse {
  key: string
  url: string
  mime: string
  size: number
}

export const uploadClient = {
  async uploadImage(file: File): Promise<UploadImageResponse> {
    const formData = new FormData()
    formData.set('image', file)

    const response = await fetch('/api/uploads/image', {
      method: 'POST',
      body: formData,
    })

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null
      throw new Error(body?.error ?? `${response.status} ${response.statusText}`.trim())
    }

    return (await response.json()) as UploadImageResponse
  },
}
