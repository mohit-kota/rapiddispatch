import { NextResponse } from "next/server";
import { openApiDocument } from "@/lib/openapi/document";
export const GET = () => NextResponse.json(openApiDocument);
