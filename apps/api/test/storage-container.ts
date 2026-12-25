import { fileURLToPath } from 'node:url';
import { GenericContainer, Wait } from 'testcontainers';

/** The same storage for pictures as `pnpm dev` has, empty. */
export const startStorage = async () => {
  const container = await new GenericContainer('chrislusf/seaweedfs:4.58')
    .withExposedPorts(8333)
    .withCopyFilesToContainer([
      {
        source: fileURLToPath(new URL('../../../infra/storage/s3.json', import.meta.url)),
        target: '/etc/seaweedfs/s3.json',
      },
    ])
    .withCommand([
      'mini',
      '-dir=/data',
      '-bucket=uploads,media',
      '-s3.config=/etc/seaweedfs/s3.json',
      '-admin.ui=false',
    ])
    .withWaitStrategy(Wait.forHttp('/healthz', 8333))
    .start();
  const url = `http://${container.getHost()}:${container.getMappedPort(8333)}`;
  return {
    env: {
      MEDIA_STORAGE_URL: url,
      MEDIA_STORAGE_KEY_ID: 'kataar-local',
      MEDIA_STORAGE_SECRET: 'kataar-local-secret',
      MEDIA_UPLOADS_BUCKET: 'uploads',
      MEDIA_PUBLIC_BUCKET: 'media',
      MEDIA_PUBLIC_URL: `${url}/media`,
    },
    stop: () => container.stop(),
  };
};
