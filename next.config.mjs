import { DevupUI } from '@devup-ui/next-plugin';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: ['tw72j8-3000.csb.app', '4d1d0bd93173165ab06c4c0fd962f67b.preview.bl.run', '732521190a016578102dd9d7b3d1b6bb.preview.bl.run'],
};

export default DevupUI(nextConfig);
