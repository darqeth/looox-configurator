import { renderToBuffer } from '@react-pdf/renderer'
import type { DocumentProps } from '@react-pdf/renderer'
import React from 'react'
import OrderDocument from './order-document'
import type { ConfigOptions } from './helpers'
import { prepareAttachmentForPdf } from './prepare-attachment'
import { haalPdfBijlage, voegPdfBijlageToe, voegVoorwaardenToe } from './samenvoegen'
import MeubelDocument from './meubel-document'
import { leesMeubel } from '@/lib/meubel-opslag'

export type OrderRenderInput = {
  orderNumber: string
  orderDate: string
  articleNumber: string | null | undefined
  status: string
  dealer: {
    name: string | null
    company: string | null
    email: string
    phone: string | null
    address: string | null
    shippingAddress?: string | null
  }
  config: {
    name: string | null
    width: number | null
    height: number | null
    options: ConfigOptions
  }
  unitPrice: number
  korting: number
  quantity: number
  notes: string | null
  attachmentUrl: string | null
}

/**
 * voorwaarden: de algemene voorwaarden als laatste pagina. Een projectorder zet dit uit
 * per regel en hangt ze één keer achter het geheel.
 */
export async function renderOrderPDF(input: OrderRenderInput, opties: { voorwaarden?: boolean } = {}): Promise<Buffer> {
  const document = await renderOrderZonderVoorwaarden(input)
  return opties.voorwaarden === false ? document : voegVoorwaardenToe(document)
}

async function renderOrderZonderVoorwaarden(input: OrderRenderInput): Promise<Buffer> {
  // Meubel (configurator 2.0): eigen document. unitPrice is hier al de nettoprijs
  // per stuk; dealerkorting en staffel bestaan bij meubels niet.
  const meubel = leesMeubel(input.config.options)
  if (meubel) {
    return voegPdfBijlageToe(await renderToBuffer(React.createElement(MeubelDocument, {
      variant: 'order',
      projectName: input.config.name,
      date: input.orderDate,
      articleNumber: input.articleNumber,
      orderNumber: input.orderNumber,
      status: input.status,
      dealer: input.dealer,
      meubel,
      unitPrice: input.unitPrice,
      quantity: input.quantity,
      notes: input.notes,
      attachmentUrl: await prepareAttachmentForPdf(meubel.attachmentUrl),
    }) as React.ReactElement<DocumentProps>), await haalPdfBijlage(meubel.attachmentUrl))
  }
  const staffelKortingPct = typeof (input.config.options as Record<string, unknown>)?.staffelKortingPct === 'number'
    ? (input.config.options as Record<string, unknown>).staffelKortingPct as number
    : undefined
  // Bijlage normaliseren zodat react-pdf 'm kan insluiten (iPhone-JPEG-fix)
  const attachmentUrl = await prepareAttachmentForPdf(input.attachmentUrl)
  return voegPdfBijlageToe(await renderToBuffer(
    React.createElement(OrderDocument, { ...input, attachmentUrl, staffelKortingPct }) as React.ReactElement<DocumentProps>
  ), await haalPdfBijlage(input.attachmentUrl))
}
