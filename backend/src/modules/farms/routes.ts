import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { getDb, schema } from '../../database/index.js';
import { sql } from 'drizzle-orm';

const farmUpdateSchema = z.object({
  name: z.string().min(2).optional(),
  location: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  timezone: z.string().optional(),
  notes: z.string().optional(),
});

const enclosureSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  capacity: z.number().int().positive().optional().default(50),
  boundaryCoordinates: z.array(z.object({ lat: z.number(), lng: z.number() })).optional(),
});

export const farmRoutes: FastifyPluginAsync = async (fastify) => {
  // GET /api/farms
  fastify.get('/', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const db = getDb();
    const allFarms = await db.select().from(schema.farms);
    return reply.send(allFarms);
  });

  // GET /api/farms/:id
  fastify.get('/:id', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const db = getDb();
    const [farm] = await db.select().from(schema.farms).where(sql`id = ${id}`).limit(1);
    if (!farm) {
      return reply.status(404).send({ error: 'Not Found', message: 'Farm not found' });
    }

    const farmEnclosures = await db.select().from(schema.enclosures).where(sql`farm_id = ${id}`);
    const [settings] = await db.select().from(schema.systemSettings).where(sql`farm_id = ${id}`).limit(1);

    return reply.send({
      ...farm,
      enclosures: farmEnclosures,
      settings,
    });
  });

  // PUT /api/farms/:id
  fastify.put('/:id', { preHandler: [fastify.authorize(['SUPER_ADMIN', 'FARM_ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = farmUpdateSchema.parse(request.body);
    const db = getDb();

    const [updated] = await db.update(schema.farms)
      .set({ ...body, updatedAt: new Date() })
      .where(sql`id = ${id}`)
      .returning();

    return reply.send(updated);
  });

  // GET /api/farms/:id/enclosures
  fastify.get('/:id/enclosures', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const db = getDb();
    const encs = await db.select().from(schema.enclosures).where(sql`farm_id = ${id}`);
    return reply.send(encs);
  });

  // POST /api/farms/:id/enclosures
  fastify.post('/:id/enclosures', { preHandler: [fastify.authorize(['SUPER_ADMIN', 'FARM_ADMIN', 'FARM_MANAGER'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = enclosureSchema.parse(request.body);
    const db = getDb();

    const [newEnc] = await db.insert(schema.enclosures).values({
      farmId: id,
      name: body.name,
      description: body.description,
      capacity: body.capacity,
      boundaryCoordinates: body.boundaryCoordinates,
    }).returning();

    return reply.status(201).send(newEnc);
  });
};

