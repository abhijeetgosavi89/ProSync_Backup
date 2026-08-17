"use client";
import React, { useState, useEffect } from 'react';
import { Button, Card, CardBody, CardHeader, Chip, Input, Pagination } from '@heroui/react';
import { MapPin, Clock, DollarSign, Users } from 'lucide-react';
import { GetCall, PostCall } from '@/app/assets/apicall';

const JobsPage = () => {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [filters, setFilters] = useState({
    department: '',
    location: '',
    jobType: ''
  });

  useEffect(() => {
    fetchJobs();
  }, [currentPage, filters]);

  const fetchJobs = async () => {
    setLoading(true);
    try {
      const params ={
        page: currentPage,
        limit: 9,
        ...filters
      };
      
      const res = await PostCall(`jobs/get-all`, params);
      if (res.status === 200) {
        setJobs(res.data.jobs);
        setTotalPages(res.data.pagination.totalPages);
      }
    } catch (error) {
      console.log('Error fetching jobs:', error);
    } finally {
      setLoading(false);
    }
  };

  const JobCard = ({ job }) => (
    <Card className="hover:shadow-lg transition-shadow">
      <CardHeader>
        <div className="flex justify-between items-start">
          <div>
            <h3 className="text-xl font-semibold">{job.title}</h3>
            <p className="text-gray-600">{job.department}</p>
          </div>
          <Chip color="primary" size="sm">{job.jobType}</Chip>
        </div>
      </CardHeader>
      <CardBody>
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm text-gray-600">
            <MapPin size={16} />
            <span>{job.location}</span>
          </div>
          
          <div className="flex items-center gap-2 text-sm text-gray-600">
            <Clock size={16} />
            <span>{job.experience}</span>
          </div>
          
          {job.salary && (
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <DollarSign size={16} />
              <span>${job.salary.min?.toLocaleString()} - ${job.salary.max?.toLocaleString()}</span>
            </div>
          )}
          
          <p className="text-sm text-gray-700 line-clamp-3">
            {job.description}
          </p>
          
          <div className="flex flex-wrap gap-2 mt-4">
            {job.skills.slice(0, 3).map((skill, index) => (
              <Chip key={index} size="sm" variant="flat" color="secondary">
                {skill}
              </Chip>
            ))}
            {job.skills.length > 3 && (
              <Chip size="sm" variant="flat" color="default">
                +{job.skills.length - 3} more
              </Chip>
            )}
          </div>
          
          <div className="flex justify-between items-center mt-6">
            <span className="text-xs text-gray-500">
              Apply by: {new Date(job.applicationDeadline).toLocaleDateString()}
            </span>
            <Button 
              color="primary" 
              size="sm"
              onClick={() => window.location.href = `/jobs/${job._id}/apply`}
            >
              Apply Now
            </Button>
          </div>
        </div>
      </CardBody>
    </Card>
  );

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-4">Available Positions</h1>
        <p className="text-gray-600">Find your dream job and join our team</p>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <Input
          placeholder="Filter by department"
          value={filters.department}
          onChange={(e) => setFilters({...filters, department: e.target.value})}
        />
        <Input
          placeholder="Filter by location"
          value={filters.location}
          onChange={(e) => setFilters({...filters, location: e.target.value})}
        />
        <select
          className="px-3 py-2 border rounded-lg"
          value={filters.jobType}
          onChange={(e) => setFilters({...filters, jobType: e.target.value})}
        >
          <option value="">All Job Types</option>
          <option value="full-time">Full Time</option>
          <option value="part-time">Part Time</option>
          <option value="contract">Contract</option>
          <option value="internship">Internship</option>
        </select>
      </div>

      {/* Jobs Grid */}
      {loading ? (
        <div className="text-center">Loading...</div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
            {jobs.map(job => (
              <JobCard key={job._id} job={job} />
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex justify-center">
              <Pagination
                total={totalPages}
                page={currentPage}
                onChange={setCurrentPage}
                showControls
                showShadow
              />
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default JobsPage;
