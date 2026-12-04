import Link from 'next/link';
import { FileQuestion, Home, LogIn } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="mb-2 flex size-10 items-center justify-center rounded-lg border border-border bg-card text-foreground">
            <FileQuestion className="size-5" />
          </div>
          <CardTitle>Page Not Found</CardTitle>
          <CardDescription>
            The page you requested does not exist or may have been moved.
          </CardDescription>
        </CardHeader>

        <CardFooter className="flex justify-end gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/login">
              <LogIn className="size-3.5" />
              Sign in
            </Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/">
              <Home className="size-3.5" />
              Go to Overview
            </Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
