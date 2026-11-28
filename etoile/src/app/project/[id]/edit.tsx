import { Redirect, useLocalSearchParams } from 'expo-router';

import { useRepoQuery } from '@/db/useRepoQuery';
import { ProjectForm } from '@/features/projects/ProjectForm';

export default function ProjectEditRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const project = useRepoQuery([], (repos) => repos.projects.get(id), [id]);
  if (!project) return <Redirect href="/studio" />;
  return <ProjectForm project={project} />;
}
